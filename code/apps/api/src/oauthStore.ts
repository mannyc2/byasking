import type { SyncSql } from "@tutor/learner-store"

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

const MAX_LIST = 1000
const SWEEP_BATCH = 100

export class KvTable {
  private readonly sql: SyncSql
  constructor(sql: SyncSql) {
    this.sql = sql
    sql.script(SCHEMA)
  }

  /** Seconds since the epoch, as KV counts expiry. */
  get(key: string, nowSeconds: number): string | null {
    const row = this.sql.all("SELECT value, expires_at FROM kv WHERE key = ?", key)[0]
    if (!row) return null
    if (row.expires_at !== null && Number(row.expires_at) <= nowSeconds) {
      this.sql.run("DELETE FROM kv WHERE key = ?", key)
      return null
    }
    return String(row.value)
  }

  getWithMetadata(key: string, nowSeconds: number): { value: string | null; metadata: unknown } {
    const value = this.get(key, nowSeconds)
    if (value === null) return { value: null, metadata: null }
    const row = this.sql.all("SELECT metadata FROM kv WHERE key = ?", key)[0]
    return { value, metadata: row?.metadata == null ? null : JSON.parse(String(row.metadata)) }
  }

  put(key: string, value: string, options: PutOptions | undefined, nowSeconds: number): void {
    const expires = options?.expiration ?? (options?.expirationTtl !== undefined ? nowSeconds + options.expirationTtl : null)
    const metadata = options?.metadata === undefined ? null : JSON.stringify(options.metadata)
    this.sql.transaction(() => {
      this.sql.run(
        "INSERT INTO kv (key, value, expires_at, metadata) VALUES (?, ?, ?, ?) " +
          "ON CONFLICT(key) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at, metadata = excluded.metadata",
        key, value, expires === null ? null : Math.floor(expires), metadata
      )
      // Expired rows go a few at a time, so no single write pays for a large sweep.
      this.sql.run(
        "DELETE FROM kv WHERE key IN (SELECT key FROM kv WHERE expires_at IS NOT NULL AND expires_at <= ? LIMIT ?)",
        nowSeconds, SWEEP_BATCH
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
    const after = options?.cursor ?? ""
    const rows = this.sql.all(
      "SELECT key, expires_at, metadata FROM kv WHERE substr(key, 1, ?) = ? AND key > ? " +
        "AND (expires_at IS NULL OR expires_at > ?) ORDER BY key LIMIT ?",
      prefix.length, prefix, after, nowSeconds, limit + 1
    )
    const page = rows.slice(0, limit)
    const keys = page.map((row): ListedKey => ({
      name: String(row.key),
      ...(row.expires_at !== null ? { expiration: Number(row.expires_at) } : {}),
      ...(row.metadata !== null ? { metadata: JSON.parse(String(row.metadata)) } : {})
    }))
    const complete = rows.length <= limit
    return complete ? { keys, list_complete: true } : { keys, list_complete: false, cursor: keys.at(-1)!.name }
  }
}

/** What the Worker calls on the store, synchronously in tests or through the Durable Object's stub. */
export interface KvBackend {
  readonly get: (key: string) => Promise<string | null>
  readonly getWithMetadata: (key: string) => Promise<{ value: string | null; metadata: unknown }>
  readonly put: (key: string, value: string, options?: PutOptions) => Promise<void>
  readonly delete: (key: string) => Promise<void>
  readonly list: (options?: ListOptions) => Promise<ListResult>
}

const readAs = (value: string | null, options: unknown) => {
  const type = typeof options === "string" ? options : (options as { type?: string } | undefined)?.type
  if (value === null) return null
  if (type === "json") return JSON.parse(value)
  if (type === "arrayBuffer") return new TextEncoder().encode(value).buffer
  return value
}

const asText = async (value: unknown): Promise<string> => {
  if (typeof value === "string") return value
  if (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) return new TextDecoder().decode(value as ArrayBuffer)
  if (value instanceof ReadableStream) return new Response(value).text()
  return String(value)
}

/** The KV namespace shape the OAuth library reads from `env.OAUTH_KV`. */
export const kvNamespace = (backend: KvBackend) => ({
  get: async (key: string, options?: unknown) => readAs(await backend.get(key), options),
  getWithMetadata: async (key: string, options?: unknown) => {
    const { value, metadata } = await backend.getWithMetadata(key)
    return { value: readAs(value, options), metadata, cacheStatus: null }
  },
  put: async (key: string, value: unknown, options?: PutOptions) => backend.put(key, await asText(value), options),
  delete: (key: string) => backend.delete(key),
  list: async (options?: ListOptions) => ({ ...(await backend.list(options)), cacheStatus: null })
})

/** A backend over a table in the same process: tests and local runs. */
export const localBackend = (table: KvTable, nowSeconds: () => number = () => Date.now() / 1000): KvBackend => ({
  get: async (key) => table.get(key, nowSeconds()),
  getWithMetadata: async (key) => table.getWithMetadata(key, nowSeconds()),
  put: async (key, value, options) => table.put(key, value, options, nowSeconds()),
  delete: async (key) => table.delete(key),
  list: async (options) => table.list(options, nowSeconds())
})
