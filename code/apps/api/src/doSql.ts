/** A value SQLite can bind or return. */
export type SqlValue = string | number | null
export type Row = Readonly<Record<string, SqlValue>>

/** Synchronous SQLite, the shape a Durable Object's `ctx.storage.sql` gives. Throwing inside `transaction` rolls it back. */
export interface SyncSql {
  readonly all: (sql: string, ...params: ReadonlyArray<SqlValue>) => ReadonlyArray<Row>
  readonly run: (sql: string, ...params: ReadonlyArray<SqlValue>) => void
  readonly script: (sql: string) => void
  readonly transaction: <A>(f: () => A) => A
}

/** The Durable Object adapter. `storage` is `ctx.storage` of a SQLite-backed object. */
export const durableObjectSql = (storage: Pick<DurableObjectStorage, "sql" | "transactionSync">): SyncSql => ({
  all: (query, ...params) => storage.sql.exec<Record<string, SqlValue>>(query, ...params).toArray(),
  run: (query, ...params) => void storage.sql.exec(query, ...params).toArray(),
  script: (query) => void storage.sql.exec(query).toArray(),
  transaction: (f) => storage.transactionSync(f)
})
