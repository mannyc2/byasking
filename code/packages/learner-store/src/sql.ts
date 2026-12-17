/** A value SQLite can bind or return. */
export type SqlValue = string | number | null

export type Row = Readonly<Record<string, SqlValue>>

/**
 * Synchronous SQLite, the shape a Durable Object's `ctx.storage.sql` gives. Everything inside `transaction` runs with
 * no await, no timer and no fetch, so a decide-and-append can't interleave with another call.
 * Throwing inside `transaction` rolls it back.
 */
export interface SyncSql {
  readonly all: (sql: string, ...params: ReadonlyArray<SqlValue>) => ReadonlyArray<Row>
  readonly run: (sql: string, ...params: ReadonlyArray<SqlValue>) => void
  readonly script: (sql: string) => void
  readonly transaction: <A>(f: () => A) => A
}

/** The Durable Object adapter. `storage` is `ctx.storage` of a SQLite-backed object. */
export const fromDurableObjectStorage = (storage: {
  readonly sql: { exec: (query: string, ...bindings: Array<unknown>) => { toArray: () => Array<Record<string, unknown>> } }
  readonly transactionSync: <A>(f: () => A) => A
}): SyncSql => ({
  all: (q, ...p) => storage.sql.exec(q, ...p).toArray() as ReadonlyArray<Row>,
  run: (q, ...p) => void storage.sql.exec(q, ...p).toArray(),
  script: (q) => void storage.sql.exec(q).toArray(),
  transaction: (f) => storage.transactionSync(f)
})
