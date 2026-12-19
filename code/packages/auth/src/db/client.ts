import { Context, Effect, Layer } from "effect"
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
  /**
   * Production: Drizzle over `D1Client`, with every query logged through Effect. The caller provides the client,
   * built from the D1 session for the request's `x-d1-bookmark` so reads after a write see it.
   */
  static readonly layer = Layer.effect(
    AuthDb,
    Effect.gen(function* () {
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
  ).pipe(Layer.provide(Layer.merge(D1Drizzle.DefaultServices, EffectLogger.layer)))
}
