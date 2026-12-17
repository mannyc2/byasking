import { DatabaseSync } from "node:sqlite"
import type { SqlValue, SyncSql } from "../src/sql.ts"

/** node:sqlite behind the same synchronous port a Durable Object gives. */
export const nodeSql = (db: DatabaseSync = new DatabaseSync(":memory:")): SyncSql => {
  let depth = 0
  return {
    all: (q, ...p) => db.prepare(q).all(...(p as Array<SqlValue>)) as any,
    run: (q, ...p) => void db.prepare(q).run(...(p as Array<SqlValue>)),
    script: (q) => db.exec(q),
    transaction: (f) => {
      const name = `sp${depth++}`
      db.exec(`SAVEPOINT ${name}`)
      try {
        const a = f()
        db.exec(`RELEASE ${name}`)
        return a
      } catch (e) {
        db.exec(`ROLLBACK TO ${name}`)
        db.exec(`RELEASE ${name}`)
        throw e
      } finally {
        depth--
      }
    }
  }
}
