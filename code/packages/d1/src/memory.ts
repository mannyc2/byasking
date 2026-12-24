/**
 * D1 on node:sqlite, for tests and the dev server only: import it by path (`@tutor/d1/memory`), never from the Worker.
 */
// @effect-diagnostics-next-line nodeBuiltinImport:off -- runs on Node, and reads the migrations a deploy applies
import { readdirSync, readFileSync } from "node:fs"
import { DatabaseSync, type SQLInputValue } from "node:sqlite"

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

/** An answer as D1 gives it, later: what `body` throws comes back as a rejection. */
const answer = <A>(body: () => A) => Promise.resolve().then(body)

/** What a test can see of the sessions opened on a fake D1 database. */
export interface D1Log {
  /** The bookmark or constraint each session was opened with. */
  readonly opened: Array<string | undefined>
  queries: number
  /** The bookmark a session that has run a query is at. */
  readonly bookmark: () => string
  /** A bookmark no session can start from. */
  refuses?: string
}

export interface FakeD1 {
  readonly d1: D1Database
  readonly log: D1Log
  /** The database itself, for what a test has to write or see directly. */
  readonly sql: DatabaseSync
}

/**
 * A database with the generated migrations in `directory`: the same files Alchemy applies on deploy, in order, named in
 * the table it names them in.
 */
const migrated = (directory: string): DatabaseSync => {
  const db = new DatabaseSync(":memory:")
  db.exec("CREATE TABLE __alchemy_migrations (id INTEGER PRIMARY KEY, name TEXT)")
  const applied = db.prepare("INSERT INTO __alchemy_migrations (name) VALUES (?)")
  const names = readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => name)
    .toSorted()
  for (const name of names) {
    db.exec(readFileSync(`${directory}/${name}/migration.sql`, "utf8"))
    applied.run(name)
  }
  return db
}

/**
 * A D1 binding over node:sqlite, with the migrations in `directory`: the calls `@effect/sql-d1`, the directory's D1
 * sessions and Better Auth's tables make. A session's bookmark counts the queries run, so a later one always compares
 * greater, and a batch is one transaction, as D1's is.
 */
export const fakeD1 = (directory: string): FakeD1 => {
  const db = migrated(directory)
  const log: D1Log = {
    opened: [],
    queries: 0,
    bookmark: () => `${log.queries.toString(16).padStart(8, "0")}-00000000-00004f5e-0badc0de`
  }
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
  const batch = (statements: ReadonlyArray<ReturnType<typeof statement>>) => {
    db.exec("BEGIN")
    try {
      const results = statements.map((one) => one.result())
      db.exec("COMMIT")
      return results
    } catch (error) {
      db.exec("ROLLBACK")
      throw error
    }
  }
  const database = {
    prepare: (sql: string) => statement(sql),
    batch: (statements: ReadonlyArray<ReturnType<typeof statement>>) => answer(() => batch(statements)),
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
        getBookmark: () => (log.queries === before ? null : log.bookmark())
      }
    }
  }
  // SAFETY: the subset of D1Database the Worker's code calls, with D1's own answers; anything else is never called.
  return { d1: database as unknown as D1Database, log, sql: db }
}
