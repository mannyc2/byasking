import { Context, Effect, Layer } from "effect"
import * as Reactivity from "effect/reactivity/Reactivity"
import type { SqlError } from "effect/sql/SqlError"
import * as D1Client from "@effect/sql-d1/D1Client"
import type { EmptyRelations } from "drizzle-orm"
import { type EffectDrizzleQueryError, EffectLogger, type QueryEffectHKTBase } from "drizzle-orm/effect-core"
import * as D1Drizzle from "drizzle-orm/effect-d1"
import type { SQLiteEffectDatabase } from "drizzle-orm/sqlite-core/effect"

/** The query kind both drivers share: queries fail with drizzle's query error and need nothing from the context. */
export interface BillingQueryHKT extends QueryEffectHKTBase {
  readonly error: EffectDrizzleQueryError
  readonly context: never
}

/** Billing's Drizzle database, on D1 in production and on node:sqlite in tests. */
export type BillingDatabase = SQLiteEffectDatabase<BillingQueryHKT, unknown, EmptyRelations>

/** Anything Drizzle can render to SQL: every insert, update and delete builder. */
export interface BatchStatement {
  readonly toSQL: () => { readonly sql: string; readonly params: ReadonlyArray<unknown> }
}

/** Billing's database. D1 has no interactive transactions, so writes that must land together go through `batch`. */
export class BillingDb extends Context.Service<
  BillingDb,
  {
    readonly db: BillingDatabase
    /** Runs every statement or none. */
    readonly batch: (statements: ReadonlyArray<BatchStatement>) => Effect.Effect<void, SqlError>
  }
>()("@tutor/billing/db/client/BillingDb") {
  /** Drizzle over the `D1Client` at hand. */
  static readonly make = Effect.gen(function* () {
    const client = yield* D1Client.D1Client
    const db = yield* D1Drizzle.make({})
    return BillingDb.of({
      db,
      batch: (statements) =>
        Effect.asVoid(
          client.batch(
            statements.map((s) => {
              const { sql, params } = s.toSQL()
              return client.unsafe(sql, params)
            })
          )
        )
    })
  })

  /** The database on the `D1Client` it is given. */
  static readonly layer = Layer.effect(BillingDb, BillingDb.make).pipe(
    Layer.provide(Layer.merge(D1Drizzle.DefaultServices, EffectLogger.layer))
  )

  /** The database behind a D1 binding. Its queries aren't logged: their values name learners and Stripe's customers. */
  static readonly layerD1 = (database: D1Database) =>
    Layer.effect(
      BillingDb,
      Effect.provideServiceEffect(BillingDb.make, D1Client.D1Client, D1Client.make({ db: database }))
    ).pipe(Layer.provide([D1Drizzle.DefaultServices, Reactivity.layer]))
}
