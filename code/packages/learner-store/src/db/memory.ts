import { fileURLToPath } from "node:url"
import { Effect, Layer } from "effect"
import * as SqliteClient from "@effect/sql-sqlite-node/SqliteClient"
import * as NodeDrizzle from "drizzle-orm/effect-sqlite-node"
import { migrate } from "drizzle-orm/effect-sqlite-node/migrator"
import { LearnerDb } from "./client.ts"

/** The generated migrations: the same files the Durable Object applies on activation. */
export const LEARNER_MIGRATIONS_DIR = fileURLToPath(new URL("../../drizzle", import.meta.url))

/**
 * A learner database on in-memory node:sqlite, migrated with Drizzle's migrator from {@link LEARNER_MIGRATIONS_DIR}.
 * For tests and local tools only: import it by path (`@tutor/learner-store/db/memory`), never from the Worker.
 */
export const LearnerDbMemory = Layer.effect(
  LearnerDb,
  Effect.gen(function* () {
    const db = yield* NodeDrizzle.makeWithDefaults()
    yield* migrate(db, { migrationsFolder: LEARNER_MIGRATIONS_DIR }).pipe(Effect.orDie)
    return LearnerDb.fromDatabase(db)
  })
).pipe(Layer.provide(SqliteClient.layer({ filename: ":memory:" })), Layer.orDie)
