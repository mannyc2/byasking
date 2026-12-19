import { DatabaseSync } from "node:sqlite"
import type { SqlValue, SyncSql } from "../../src/doSql.ts"

/** node:sqlite behind the same synchronous port a Durable Object gives. */
export const nodeSql = (db: DatabaseSync = new DatabaseSync(":memory:")): SyncSql => {
  let depth = 0
  return {
    all: (query, ...params) => db.prepare(query).all(...params) as ReadonlyArray<Readonly<Record<string, SqlValue>>>,
    run: (query, ...params) => void db.prepare(query).run(...params),
    script: (query) => db.exec(query),
    transaction: (f) => {
      const name = `sp${depth++}`
      db.exec(`SAVEPOINT ${name}`)
      try {
        const result = f()
        db.exec(`RELEASE ${name}`)
        return result
      } catch (error) {
        db.exec(`ROLLBACK TO ${name}`)
        db.exec(`RELEASE ${name}`)
        throw error
      } finally {
        depth--
      }
    }
  }
}
