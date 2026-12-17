import { DatabaseSync } from "node:sqlite"

/** A D1Database stand-in over node:sqlite: enough of the binding for @effect/sql-d1 and the OAuth tests. */
export const fakeD1 = (db: DatabaseSync = new DatabaseSync(":memory:")): any => {
  const statement = (sql: string, params: ReadonlyArray<unknown> = []) => {
    const args = params.map((p) => (typeof p === "boolean" ? Number(p) : p)) as any[]
    const reader = () => db.prepare(sql)
    return {
      bind: (...next: ReadonlyArray<unknown>) => statement(sql, next),
      all: async () => {
        const s = reader()
        const results = (s as any).columns().length > 0 ? s.all(...args) : (s.run(...args), [])
        return { results, success: true, meta: {} }
      },
      raw: async () => {
        const s = reader()
        if ((s as any).columns().length === 0) {
          s.run(...args)
          return []
        }
        ;(s as any).setReturnArrays(true)
        return s.all(...args)
      },
      run: async () => {
        reader().run(...args)
        return { success: true, meta: {} }
      },
      first: async () => (reader().get(...args) as any) ?? null
    }
  }
  return {
    prepare: (sql: string) => statement(sql),
    batch: async (stmts: Array<any>) => {
      db.exec("BEGIN")
      try {
        const out = []
        for (const s of stmts) out.push(await s.all())
        db.exec("COMMIT")
        return out
      } catch (e) {
        db.exec("ROLLBACK")
        throw e
      }
    },
    exec: async (sql: string) => {
      db.exec(sql)
      return { count: 0, duration: 0 }
    }
  }
}
