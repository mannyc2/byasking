import { DatabaseSync } from "node:sqlite"
import type { SqlValue, SyncSql } from "../doSql.ts"

/**
 * node:sqlite behind the synchronous port a Durable Object's storage gives, for the tests of every package that runs the
 * Worker's code and for the dev server. The Worker imports none of it, so none of it is deployed.
 */
export const nodeSql = (): SyncSql => {
  const db = new DatabaseSync(":memory:")
  let savepoints = 0
  return {
    all: (query, ...params) =>
      db
        .prepare(query)
        .all(...params)
        .map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, asSqlValue(value)]))),
    run: (query, ...params) => void db.prepare(query).run(...params),
    script: (query) => db.exec(query),
    transaction: (body) => {
      const name = `sp${savepoints++}`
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
  }
}

const asSqlValue = (value: unknown): SqlValue =>
  typeof value === "string" || typeof value === "number" || value === null
    ? value
    : typeof value === "bigint"
      ? Number(value)
      : JSON.stringify(value)
