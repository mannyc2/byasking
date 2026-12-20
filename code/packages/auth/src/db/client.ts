import { Context, Effect, Layer } from "effect"
import * as Reactivity from "effect/reactivity/Reactivity"
import type { SqlError } from "effect/sql/SqlError"
import * as D1Client from "@effect/sql-d1/D1Client"
import type { EmptyRelations } from "drizzle-orm"
import { type EffectDrizzleQueryError, EffectLogger, type QueryEffectHKTBase } from "drizzle-orm/effect-core"
import * as D1Drizzle from "drizzle-orm/effect-d1"
import type { SQLiteEffectDatabase } from "drizzle-orm/sqlite-core/effect"

/** The query kind both drivers share: queries fail with drizzle's query error and need nothing from the context. */
export interface AuthQueryHKT extends QueryEffectHKTBase {
  readonly error: EffectDrizzleQueryError
  readonly context: never
}

/** The directory's Drizzle database, on D1 in production and on node:sqlite in tests. */
export type AuthDatabase = SQLiteEffectDatabase<AuthQueryHKT, unknown, EmptyRelations>

export type AuthDbError = EffectDrizzleQueryError | SqlError

/** Anything Drizzle can render to SQL: every insert, update and delete builder. */
export interface BatchStatement {
  readonly toSQL: () => { readonly sql: string; readonly params: ReadonlyArray<unknown> }
}

/**
 * The global directory database. D1 has no interactive transactions, so writes that must land together go through
 * `batch`, which D1 runs as one atomic request.
 */
export class AuthDb extends Context.Service<
  AuthDb,
  {
    readonly db: AuthDatabase
    readonly batch: (statements: ReadonlyArray<BatchStatement>) => Effect.Effect<void, SqlError>
  }
>()("@tutor/auth/db/client/AuthDb") {
  /** Drizzle over the `D1Client` at hand. */
  static readonly make = Effect.gen(function* () {
    const client = yield* D1Client.D1Client
    const db = yield* D1Drizzle.make({})
    return AuthDb.of({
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

  /** What every database shares, whichever session it reads: query logging, Drizzle's cache and reactivity. */
  static readonly layerShared = Layer.mergeAll(D1Drizzle.DefaultServices, Reactivity.layer).pipe(
    Layer.provideMerge(EffectLogger.layer)
  )

  /**
   * The database on one D1 session, for as long as the scope. The caller opens the session from the request's
   * `x-d1-bookmark` so reads after a write see it, and builds {@link AuthDb.layerShared} once for all of them.
   */
  static readonly fromD1 = Effect.fn("AuthDb.fromD1")(function* (database: D1Database) {
    return yield* Effect.provideService(AuthDb.make, D1Client.D1Client, yield* D1Client.make({ db: database }))
  })

  /** The database on the `D1Client` it is given. */
  static readonly layer = Layer.effect(AuthDb, AuthDb.make).pipe(
    Layer.provide(Layer.merge(D1Drizzle.DefaultServices, EffectLogger.layer))
  )
}
