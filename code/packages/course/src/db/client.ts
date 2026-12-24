import * as D1Store from "@tutor/d1/store"
import { Context, Effect, Layer } from "effect"
import { type Column, getColumns, type InferInsertModel, type SQL, sql, type Table } from "drizzle-orm"

export type CourseDbError = D1Store.D1StoreError

/** The catalogue database. */
export class CourseDb extends Context.Service<CourseDb, D1Store.D1Store>()("@tutor/course/db/client/CourseDb") {
  /** The database behind a D1 binding. Its queries aren't logged: their values are whole texts and what reports say. */
  static readonly layerD1 = (database: D1Database) =>
    Layer.effect(CourseDb, D1Store.open(database)).pipe(Layer.provide(D1Store.layerQuiet))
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
