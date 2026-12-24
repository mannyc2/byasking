/**
 * What every D1 database here is: Drizzle, and a `batch` for the writes that must land together. The directory, the
 * catalogue and billing each name their own service over it, so one can't be given where another is asked for.
 */
import { Effect, Layer } from "effect"
import * as Reactivity from "effect/reactivity/Reactivity"
import type { SqlError } from "effect/sql/SqlError"
import * as D1Client from "@effect/sql-d1/D1Client"
import { type EffectDrizzleQueryError, EffectLogger } from "drizzle-orm/effect-core"
import * as D1Drizzle from "drizzle-orm/effect-d1"

export type D1StoreError = EffectDrizzleQueryError | SqlError

/** Anything Drizzle can render to SQL: every insert, update and delete builder. */
export interface BatchStatement {
  readonly toSQL: () => { readonly sql: string; readonly params: ReadonlyArray<unknown> }
}

export interface D1Store {
  readonly db: D1Drizzle.EffectSQLiteD1Database
  /** Runs every statement or none. D1 has no interactive transactions, and runs a batch as one atomic request. */
  readonly batch: (statements: ReadonlyArray<BatchStatement>) => Effect.Effect<void, SqlError>
}

/** What a store needs besides its binding. Its queries aren't logged, since their values are what learners own. */
export const layerQuiet = Layer.merge(D1Drizzle.DefaultServices, Reactivity.layer)

/** The same, with a logger that writes each query down. */
export const layerLogged = Layer.merge(layerQuiet, EffectLogger.layer)

/** Drizzle over a D1 binding, or over one session of it, for as long as the scope. */
export const open = Effect.fnUntraced(function* (database: D1Database) {
  const client = yield* D1Client.make({ db: database })
  const db = yield* Effect.provideService(D1Drizzle.make({}), D1Client.D1Client, client)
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
