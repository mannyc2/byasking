import { Context, Effect, Layer } from "effect"
import * as Reactivity from "effect/reactivity/Reactivity"
import type { SqlError } from "effect/sql/SqlError"
import * as D1Client from "@effect/sql-d1/D1Client"
import {
  type Column,
  type EmptyRelations,
  getColumns,
  type InferInsertModel,
  type SQL,
  sql,
  type Table
} from "drizzle-orm"
import type { EffectDrizzleQueryError, QueryEffectHKTBase } from "drizzle-orm/effect-core"
import * as D1Drizzle from "drizzle-orm/effect-d1"
import type { SQLiteEffectDatabase } from "drizzle-orm/sqlite-core/effect"

/** The query kind both drivers share: queries fail with drizzle's query error and need nothing from the context. */
export interface CourseQueryHKT extends QueryEffectHKTBase {
  readonly error: EffectDrizzleQueryError
  readonly context: never
}

/** The catalogue's Drizzle database, on D1 in production and on node:sqlite in tests. */
export type CourseDatabase = SQLiteEffectDatabase<CourseQueryHKT, unknown, EmptyRelations>

export type CourseDbError = EffectDrizzleQueryError | SqlError

/** Anything Drizzle can render to SQL: every insert, update and delete builder. */
export interface BatchStatement {
  readonly toSQL: () => { readonly sql: string; readonly params: ReadonlyArray<unknown> }
}

/** The catalogue database. D1 has no interactive transactions, so writes that must land together go through `batch`. */
export class CourseDb extends Context.Service<
  CourseDb,
  {
    readonly db: CourseDatabase
    readonly batch: (statements: ReadonlyArray<BatchStatement>) => Effect.Effect<void, SqlError>
  }
>()("@tutor/course/db/client/CourseDb") {
  /** Drizzle over the `D1Client` at hand. */
  static readonly make = Effect.gen(function* () {
    const client = yield* D1Client.D1Client
    const db = yield* D1Drizzle.make({})
    return CourseDb.of({
      db,
      batch: (statements) =>
        Effect.asVoid(
          client.batch(
            statements.map((s) => {
              const { params, sql: text } = s.toSQL()
              return client.unsafe(text, params)
            })
          )
        )
    })
  })

  /** The database behind a D1 binding. Its queries aren't logged: their values are whole texts and what reports say. */
  static readonly layerD1 = (database: D1Database) =>
    Layer.effect(
      CourseDb,
      Effect.provideServiceEffect(CourseDb.make, D1Client.D1Client, D1Client.make({ db: database }))
    ).pipe(Layer.provide([D1Drizzle.DefaultServices, Reactivity.layer]))
}

/** A storage failure is a defect: the caller can do nothing about it but try again. */
export const stored = <A, E extends { readonly _tag: string }, R>(effect: Effect.Effect<A, E | CourseDbError, R>) =>
  Effect.catchTag(effect, ["EffectDrizzleQueryError", "SqlError"], (error) => Effect.die(error))

/** A list as one bound value, read back a row for each: D1 refuses a statement with more than 100 values. */
export const eachOf = (values: ReadonlyArray<string>): SQL => sql`json_each(${JSON.stringify(values)})`

export const isOneOf = (column: Column | SQL, values: ReadonlyArray<string>): SQL =>
  sql`${column} IN (SELECT value FROM ${eachOf(values)})`

/** Rows to insert, all of them as one bound value. Every column of the table has to be in them. */
export const jsonRows = <T extends Table>(table: T, rows: ReadonlyArray<InferInsertModel<T>>): SQL => {
  const fields = Object.keys(getColumns(table)).map((key) => sql.raw(`value ->> '${key}'`))
  // An upsert after a SELECT needs a WHERE, or SQLite takes its ON for a join's.
  return sql`SELECT ${sql.join(fields, sql`, `)} FROM json_each(${JSON.stringify(rows)}) WHERE true`
}
