/**
 * What every D1 database here is: Drizzle, and a `batch` for the writes that must land together. The directory, the
 * catalogue and billing each name their own service over it, so one can't be given where another is asked for.
 */
import { Effect, Layer } from "effect"
import * as Reactivity from "effect/reactivity/Reactivity"
import type { SqlError } from "effect/sql/SqlError"
import * as D1Client from "@effect/sql-d1/D1Client"
import type { EmptyRelations } from "drizzle-orm"
import { type EffectDrizzleQueryError, EffectLogger, type QueryEffectHKTBase } from "drizzle-orm/effect-core"
import * as D1Drizzle from "drizzle-orm/effect-d1"
import type { SQLiteEffectDatabase } from "drizzle-orm/sqlite-core/effect"

/** The query kind both drivers share: queries fail with drizzle's query error and need nothing from the context. */
interface QueryHKT extends QueryEffectHKTBase {
  readonly error: EffectDrizzleQueryError
  readonly context: never
}

/** A Drizzle database, on D1 in production and on node:sqlite in tests. */
export type D1Drizzled = SQLiteEffectDatabase<QueryHKT, unknown, EmptyRelations>

export type D1StoreError = EffectDrizzleQueryError | SqlError

/** Anything Drizzle can render to SQL: every insert, update and delete builder. */
export interface BatchStatement {
  readonly toSQL: () => { readonly sql: string; readonly params: ReadonlyArray<unknown> }
}

export interface D1Store {
  readonly db: D1Drizzled
  /** Runs every statement or none. D1 has no interactive transactions, and runs a batch as one atomic request. */
  readonly batch: (statements: ReadonlyArray<BatchStatement>) => Effect.Effect<void, SqlError>
}

/** Drizzle over the `D1Client` at hand. */
export const make = Effect.gen(function* () {
  const client = yield* D1Client.D1Client
  const db = yield* D1Drizzle.make({})
  const store: D1Store = {
    db,
    batch: (statements) =>
      Effect.asVoid(
        client.batch(
          statements.map((statement) => {
            const { params, sql } = statement.toSQL()
            return client.unsafe(sql, params)
          })
        )
      )
  }
  return store
})

/** What a store needs besides its client: Drizzle's cache, and a logger that writes each query down. */
export const layerLogged = Layer.merge(D1Drizzle.DefaultServices, EffectLogger.layer)

/** What stores over many sessions of one database share, so it's built once for all of them. */
export const layerShared = Layer.mergeAll(D1Drizzle.DefaultServices, Reactivity.layer).pipe(
  Layer.provideMerge(EffectLogger.layer)
)

/** What a store on a binding needs. Its queries aren't logged, since their values are what learners own. */
export const layerQuiet = Layer.merge(D1Drizzle.DefaultServices, Reactivity.layer)

/** Drizzle over a D1 binding, or over one session of it, for as long as the scope. */
export const open = (database: D1Database) =>
  Effect.provideServiceEffect(make, D1Client.D1Client, D1Client.make({ db: database }))
