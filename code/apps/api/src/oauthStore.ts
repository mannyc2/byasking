import { Clock, Effect, Predicate } from "effect"
import type { SyncSql } from "./doSql.ts"

/**
 * The OAuth library's storage, kept in one SQLite-backed Durable Object instead of instant KV (the owner's choice,
 * Dec 16): it works on any account, reads its own writes at once, and has no one-write-a-second cap.
 * The library talks to it as if it were a KV namespace, so `KvTable` implements the KV calls it makes:
 * get, put (with expiry and key metadata), delete, and list by prefix with a cursor.
 */
export interface PutOptions {
  readonly expirationTtl?: number
  readonly expiration?: number
  readonly metadata?: unknown
}

export interface ListOptions {
  readonly prefix?: string | null
  readonly limit?: number
  readonly cursor?: string | null
}

export interface ListedKey {
  readonly name: string
  readonly expiration?: number
  readonly metadata?: unknown
}

export interface ListResult {
  readonly keys: ReadonlyArray<ListedKey>
  readonly list_complete: boolean
  readonly cursor?: string
}

const SCHEMA = `CREATE TABLE IF NOT EXISTS kv (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  expires_at INTEGER,
  metadata TEXT
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS kv_expires ON kv(expires_at) WHERE expires_at IS NOT NULL;`

const fromJson = (text: string): unknown => JSON.parse(text)

const MAX_LIST = 1000
const SWEEP_BATCH = 100
/** The highest code point there is. No key uses it, so a prefix followed by it sorts after every key under the prefix. */
const LAST_CHARACTER = "\u{10FFFF}"

export class KvTable {
  private readonly sql: SyncSql
  constructor(sql: SyncSql) {
    this.sql = sql
    sql.script(SCHEMA)
  }

  /** Seconds since the epoch, as KV counts expiry. */
  get(key: string, nowSeconds: number): string | null {
    return this.getWithMetadata(key, nowSeconds).value
  }

  getWithMetadata(key: string, nowSeconds: number): { value: string | null; metadata: unknown } {
    const row = this.sql.all("SELECT value, expires_at, metadata FROM kv WHERE key = ?", key)[0]
    if (!row) return { value: null, metadata: null }
    if (row.expires_at !== null && Number(row.expires_at) <= nowSeconds) {
      this.sql.run("DELETE FROM kv WHERE key = ?", key)
      return { value: null, metadata: null }
    }
    return { value: String(row.value), metadata: row.metadata === null ? null : fromJson(String(row.metadata)) }
  }

  put(key: string, value: string, options: PutOptions | undefined, nowSeconds: number): void {
    const expires =
      options?.expiration ?? (options?.expirationTtl !== undefined ? nowSeconds + options.expirationTtl : null)
    const metadata = options?.metadata === undefined ? null : JSON.stringify(options.metadata)
    this.sql.transaction(() => {
      this.sql.run(
        "INSERT INTO kv (key, value, expires_at, metadata) VALUES (?, ?, ?, ?) " +
          "ON CONFLICT(key) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at, metadata = excluded.metadata",
        key,
        value,
        expires === null ? null : Math.floor(expires),
        metadata
      )
      // Expired rows go a few at a time, so no single write pays for a large sweep.
      this.sql.run(
        "DELETE FROM kv WHERE key IN (SELECT key FROM kv WHERE expires_at IS NOT NULL AND expires_at <= ? LIMIT ?)",
        nowSeconds,
        SWEEP_BATCH
      )
    })
  }

  delete(key: string): void {
    this.sql.run("DELETE FROM kv WHERE key = ?", key)
  }

  /** Keys in order. The cursor is the last key returned, so a page never skips or repeats a key. */
  list(options: ListOptions | undefined, nowSeconds: number): ListResult {
    const prefix = options?.prefix ?? ""
    const limit = Math.max(1, Math.min(options?.limit ?? MAX_LIST, MAX_LIST))
    // Keys compare by their UTF-8 bytes, so everything under the prefix lies between these two and the primary key's
    // own order finds it without reading the rest.
    const cursor = options?.cursor ?? ""
    const [from, after] = cursor.startsWith(prefix) && cursor !== "" ? [cursor, ">"] : [prefix, ">="]
    const rows = this.sql.all(
      `SELECT key, expires_at, metadata FROM kv WHERE key ${after} ? AND key < ? ` +
        "AND (expires_at IS NULL OR expires_at > ?) ORDER BY key LIMIT ?",
      from,
      `${prefix}${LAST_CHARACTER}`,
      nowSeconds,
      limit + 1
    )
    const page = rows.slice(0, limit)
    const keys = page.map((row): ListedKey => ({
      name: String(row.key),
      ...(row.expires_at !== null ? { expiration: Number(row.expires_at) } : {}),
      ...(row.metadata !== null ? { metadata: fromJson(String(row.metadata)) } : {})
    }))
    const last = keys.at(-1)
    return rows.length <= limit || last === undefined
      ? { keys, list_complete: true }
      : { keys, list_complete: false, cursor: last.name }
  }
}

/** The store as the Worker reaches it: through the Durable Object's stub, or over a table in the same process. */
export interface KvBackend {
  readonly get: (key: string) => Effect.Effect<string | null>
  readonly getWithMetadata: (key: string) => Effect.Effect<{ value: string | null; metadata: unknown }>
  readonly put: (key: string, value: string, options?: PutOptions) => Effect.Effect<void>
  readonly delete: (key: string) => Effect.Effect<void>
  readonly list: (options?: ListOptions) => Effect.Effect<ListResult>
}

const nowSeconds = Effect.map(Clock.currentTimeMillis, (millis) => millis / 1000)

/** A backend over a table: what the Durable Object serves, and what tests and local runs use. */
export const tableBackend = (table: KvTable): KvBackend => ({
  get: (key) => Effect.map(nowSeconds, (now) => table.get(key, now)),
  getWithMetadata: (key) => Effect.map(nowSeconds, (now) => table.getWithMetadata(key, now)),
  put: (key, value, options) => Effect.map(nowSeconds, (now) => table.put(key, value, options, now)),
  delete: (key) => Effect.sync(() => table.delete(key)),
  list: (options) => Effect.map(nowSeconds, (now) => table.list(options, now))
})

/**
 * A backend over a Durable Object, named again by every call. A handle on an object belongs to the request that made
 * it, and Cloudflare refuses one kept for the next, so a service that outlives a request can't hold one.
 */
export const namedEachCall = (object: () => KvBackend): KvBackend => ({
  get: (key) => Effect.suspend(() => object().get(key)),
  getWithMetadata: (key) => Effect.suspend(() => object().getWithMetadata(key)),
  put: (key, value, options) => Effect.suspend(() => object().put(key, value, options)),
  delete: (key) => Effect.suspend(() => object().delete(key)),
  list: (options) => Effect.suspend(() => object().list(options))
})

const readAs = (value: string | null, options: unknown): unknown => {
  const type = Predicate.hasProperty(options, "type") ? options.type : options
  if (value === null) return null
  if (type === "json") return fromJson(value)
  if (type === "arrayBuffer") return new TextEncoder().encode(value).buffer
  return value
}

const asText = (value: unknown): Effect.Effect<string> =>
  Predicate.isString(value)
    ? Effect.succeed(value)
    : value instanceof ArrayBuffer || ArrayBuffer.isView(value)
      ? Effect.succeed(new TextDecoder().decode(value))
      : value instanceof ReadableStream
        ? Effect.promise(() => new Response(value).text())
        : Effect.succeed(String(value))

/**
 * The KV namespace shape the OAuth library reads from `env.OAUTH_KV`. The library calls it with Promises, so this is
 * where its calls come back into Effect: `run` carries the request's own context.
 */
export const kvNamespace = (backend: KvBackend, run: <A>(effect: Effect.Effect<A>) => Promise<A>) => ({
  get: (key: string, options?: unknown) => run(Effect.map(backend.get(key), (value) => readAs(value, options))),
  getWithMetadata: (key: string, options?: unknown) =>
    run(
      Effect.map(backend.getWithMetadata(key), ({ metadata, value }) => ({
        value: readAs(value, options),
        metadata,
        cacheStatus: null
      }))
    ),
  put: (key: string, value: unknown, options?: PutOptions) =>
    run(Effect.flatMap(asText(value), (text) => backend.put(key, text, options))),
  delete: (key: string) => run(backend.delete(key)),
  list: (options?: ListOptions) => run(Effect.map(backend.list(options), (page) => ({ ...page, cacheStatus: null })))
})
