// Cloudflare's two databases over node:sqlite, for the tests of every package that runs the Worker's code and for the
// dev server. The Worker imports none of it, so none of it is deployed.
// @effect-diagnostics-next-line nodeBuiltinImport:off -- runs on Node, and reads the migrations a deploy applies
import { readdirSync, readFileSync } from "node:fs"
import { DatabaseSync, type SQLInputValue } from "node:sqlite"
import type { SqlValue, SyncSql } from "../doSql.ts"

const asInput = (value: unknown): SQLInputValue =>
  typeof value === "boolean"
    ? Number(value)
    : value === undefined
      ? null
      : typeof value === "string" ||
          typeof value === "number" ||
          typeof value === "bigint" ||
          value === null ||
          value instanceof Uint8Array
        ? value
        : JSON.stringify(value)

/** Runs `body` whole or not at all: whatever it wrote before it threw is undone. */
const allOrNothing = <A>(db: DatabaseSync, name: string, body: () => A): A => {
  db.exec(`SAVEPOINT ${name}`)
  try {
    const result = body()
    db.exec(`RELEASE ${name}`)
    return result
  } catch (error) {
    db.exec(`ROLLBACK TO ${name}`)
    db.exec(`RELEASE ${name}`)
    throw error
  }
}

/** An answer as D1 gives it, later: what `body` throws comes back as a rejection. */
const answer = <A>(body: () => A) => Promise.resolve().then(body)

/** What a test can see of the sessions opened on a fake D1 database. */
export interface D1Log {
  /** The bookmark or constraint each session was opened with. */
  readonly opened: Array<string | undefined>
  queries: number
  /** A bookmark no session can start from. */
  refuses?: string
}

export const bookmarkAt = (queries: number) => `${queries.toString(16).padStart(8, "0")}-00000000-00004f5e-0badc0de`

/**
 * A D1 binding over node:sqlite: the calls `@effect/sql-d1`, the directory's D1 sessions and Better Auth's tables
 * make. A session's bookmark counts the queries run, so a later one always compares greater, and a batch is one
 * transaction, as D1's is.
 */
export const fakeD1 = (db: DatabaseSync = new DatabaseSync(":memory:")): { d1: D1Database; log: D1Log } => {
  const log: D1Log = { opened: [], queries: 0 }
  const statement = (sql: string, params: ReadonlyArray<unknown> = []) => {
    const args = params.map(asInput)
    const rows = (asArrays: boolean) => {
      log.queries++
      const prepared = db.prepare(sql)
      if (prepared.columns().length === 0) {
        return { rows: [], changes: Number(prepared.run(...args).changes) }
      }
      prepared.setReturnArrays(asArrays)
      return { rows: prepared.all(...args), changes: 0 }
    }
    const result = () => {
      const { changes, rows: results } = rows(false)
      return { results, success: true, meta: { changes } }
    }
    return {
      result,
      bind: (...next: ReadonlyArray<unknown>) => statement(sql, next),
      all: () => answer(result),
      run: () => answer(result),
      raw: () => answer(() => rows(true).rows),
      first: () => answer(() => rows(false).rows[0] ?? null)
    }
  }
  const database = {
    prepare: (sql: string) => statement(sql),
    batch: (statements: ReadonlyArray<ReturnType<typeof statement>>) =>
      answer(() => allOrNothing(db, "d1_batch", () => statements.map((one) => one.result()))),
    exec: (sql: string) =>
      answer(() => {
        db.exec(sql)
        return { count: 0, duration: 0 }
      }),
    dump: () => answer(() => new ArrayBuffer(0)),
    withSession: (constraint?: string) => {
      if (constraint !== undefined && constraint === log.refuses) throw new Error("D1_ERROR: bookmark is too old")
      log.opened.push(constraint)
      const before = log.queries
      return {
        prepare: database.prepare,
        batch: database.batch,
        getBookmark: () => (log.queries === before ? null : bookmarkAt(log.queries))
      }
    }
  }
  // SAFETY: the subset of D1Database the Worker's code calls, with D1's own answers; anything else is never called.
  return { d1: database as unknown as D1Database, log }
}

/** A database with the generated migrations in `directory`: the same files Alchemy applies on deploy, in order. */
export const migrated = (directory: string): DatabaseSync => {
  const db = new DatabaseSync(":memory:")
  const names = readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => name)
    .toSorted()
  for (const name of names) db.exec(readFileSync(`${directory}/${name}/migration.sql`, "utf8"))
  return db
}

/** node:sqlite behind the synchronous port a Durable Object's storage gives. */
export const nodeSql = (db: DatabaseSync = new DatabaseSync(":memory:")): SyncSql => {
  const depth = { savepoints: 0 }
  const rowsOf = (query: string, params: ReadonlyArray<SqlValue>): ReadonlyArray<Readonly<Record<string, SqlValue>>> =>
    db
      .prepare(query)
      .all(...params.map(asInput))
      .map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, asSqlValue(value)])))
  return {
    all: (query, ...params) => rowsOf(query, params),
    run: (query, ...params) => void db.prepare(query).run(...params.map(asInput)),
    script: (query) => db.exec(query),
    transaction: (f) => allOrNothing(db, `sp${depth.savepoints++}`, f)
  }
}

const asSqlValue = (value: unknown): SqlValue =>
  typeof value === "string" || typeof value === "number" || value === null
    ? value
    : typeof value === "bigint"
      ? Number(value)
      : JSON.stringify(value)
