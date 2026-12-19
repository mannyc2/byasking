import { Context, Effect, Predicate } from "effect"
import type { SqlError } from "effect/sql/SqlError"
import type { EmptyRelations } from "drizzle-orm"
import type { EffectDrizzleQueryError, QueryEffectHKTBase } from "drizzle-orm/effect-core"
import type { SQLiteEffectDatabase } from "drizzle-orm/sqlite-core/effect"

/** The query kind both drivers share: queries fail with drizzle's query error and need nothing from the context. */
export interface LearnerQueryHKT extends QueryEffectHKTBase {
  readonly error: EffectDrizzleQueryError
  readonly context: never
}

/** The learner's Drizzle database: Durable Object SQLite in production, node:sqlite in tests. */
export type LearnerDatabase = SQLiteEffectDatabase<LearnerQueryHKT, unknown, EmptyRelations>

export type DbError = EffectDrizzleQueryError | SqlError

const isDbError = (e: unknown): boolean =>
  Predicate.isTagged(e, "EffectDrizzleQueryError") || Predicate.isTagged(e, "SqlError")

/** At a boundary, a storage failure is a defect: the caller can only retry, and the object resets on its own. */
export const dieOnDbError = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.catchIf(
    effect,
    (e): e is Extract<E, DbError> => isDbError(e),
    (e) => Effect.die(e)
  )

/**
 * The learner's database and its one atomic boundary. Queries made with `db` inside `transaction` run in that
 * transaction: both drivers keep the transaction on the fiber, so repositories never need a transaction handle.
 */
export class LearnerDb extends Context.Service<
  LearnerDb,
  {
    readonly db: LearnerDatabase
    readonly transaction: <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E | SqlError, R>
  }
>()("@tutor/learner-store/db/client/LearnerDb") {
  static readonly fromDatabase = (db: LearnerDatabase): LearnerDb["Service"] =>
    LearnerDb.of({ db, transaction: (effect) => db.transaction(() => effect) })
}
