import { fileURLToPath } from "node:url"
import { Effect, Layer } from "effect"
import * as SqliteClient from "@effect/sql-sqlite-node/SqliteClient"
import { EffectLogger } from "drizzle-orm/effect-core"
import * as NodeDrizzle from "drizzle-orm/effect-sqlite-node"
import { migrate } from "drizzle-orm/effect-sqlite-node/migrator"
import { LearnerDb } from "./client.ts"
import { MAX_BOUND_VALUES } from "./statements.ts"

/** The generated migrations: the same files the Durable Object applies on activation. */
export const LEARNER_MIGRATIONS_DIR = fileURLToPath(new URL("../../drizzle", import.meta.url))

/** node:sqlite binds far more values per statement than a Durable Object does, so a query over that cap dies here too. */
const DurableObjectLimits = Layer.succeed(EffectLogger, {
  logQuery: (query, params) =>
    params.length > MAX_BOUND_VALUES
      ? Effect.die(`A Durable Object refuses ${params.length} bound values in one statement: ${query.slice(0, 120)}`)
      : Effect.void
})

/**
 * A learner database on in-memory node:sqlite, migrated with Drizzle's migrator from {@link LEARNER_MIGRATIONS_DIR}.
 * For tests and local tools only: import it by path (`@tutor/learner-store/db/memory`), never from the Worker.
 */
export const LearnerDbMemory = Layer.effect(
  LearnerDb,
  Effect.gen(function* () {
    const db = yield* NodeDrizzle.make()
    yield* migrate(db, { migrationsFolder: LEARNER_MIGRATIONS_DIR }).pipe(Effect.orDie)
    return LearnerDb.fromDatabase(db)
  })
).pipe(
  Layer.provide(DurableObjectLimits),
  Layer.provide(NodeDrizzle.DefaultServices),
  Layer.provide(SqliteClient.layer({ filename: ":memory:" })),
  Layer.orDie
)
