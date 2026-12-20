import { DatabaseSync } from "node:sqlite"

/** What a test can see of the sessions opened on a fake D1 database. */
export interface D1Log {
  /** The bookmark or constraint each session was opened with. */
  readonly opened: Array<string | undefined>
  queries: number
  /** A bookmark no session can start from. */
  refuses?: string
}

/**
 * A D1Database stand-in over node:sqlite: enough of the binding for @effect/sql-d1, with sessions. A session's bookmark
 * counts the queries the database has run, so a later bookmark always compares greater.
 */
export const fakeD1 = (db: DatabaseSync = new DatabaseSync(":memory:")): { d1: D1Database; log: D1Log } => {
  const log: D1Log = { opened: [], queries: 0 }
  const statement = (sql: string, params: ReadonlyArray<unknown> = []): any => {
    const args = params.map((p) => (typeof p === "boolean" ? Number(p) : p)) as any[]
    const rows = (asArrays: boolean) => {
      log.queries++
      const s = db.prepare(sql)
      if (s.columns().length === 0) {
        s.run(...args)
        return []
      }
      s.setReturnArrays(asArrays)
      return s.all(...args)
    }
    return {
      bind: (...next: ReadonlyArray<unknown>) => statement(sql, next),
      all: async () => ({ results: rows(false), success: true, meta: {} }),
      raw: async () => rows(true),
      run: async () => ({ results: rows(false), success: true, meta: {} }),
      first: async () => rows(false)[0] ?? null
    }
  }
  const database = {
    prepare: (sql: string) => statement(sql),
    batch: async (statements: Array<any>) => Promise.all(statements.map((s) => s.all())),
    exec: async (sql: string) => {
      db.exec(sql)
      return { count: 0, duration: 0 }
    },
    dump: async () => new ArrayBuffer(0),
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
  const d1: D1Database = database
  return { d1, log }
}

export const bookmarkAt = (queries: number) => `${queries.toString(16).padStart(8, "0")}-00000000-00004f5e-0badc0de`
