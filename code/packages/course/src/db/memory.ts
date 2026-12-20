import { fileURLToPath } from "node:url"
import { Effect, Layer } from "effect"
import * as SqliteClient from "@effect/sql-sqlite-node/SqliteClient"
import * as NodeDrizzle from "drizzle-orm/effect-sqlite-node"
import { migrate } from "drizzle-orm/effect-sqlite-node/migrator"
import { CourseDb } from "./client.ts"

/** The generated migrations: the same files a deploy applies to D1. */
export const COURSE_MIGRATIONS_DIR = fileURLToPath(new URL("../../drizzle", import.meta.url))

/**
 * The catalogue on an in-memory node:sqlite database, migrated from {@link COURSE_MIGRATIONS_DIR}. For tests and local
 * tools only: import it by path (`@tutor/course/db/memory`), never from the Worker.
 */
export const CourseDbMemory = Layer.effect(
  CourseDb,
  Effect.gen(function* () {
    const client = yield* SqliteClient.SqliteClient
    const db = yield* NodeDrizzle.makeWithDefaults()
    yield* migrate(db, { migrationsFolder: COURSE_MIGRATIONS_DIR }).pipe(Effect.orDie)
    return CourseDb.of({
      db,
      batch: (statements) =>
        client.withTransaction(
          Effect.forEach(
            statements,
            (s) => {
              const { params, sql } = s.toSQL()
              return client.unsafe(sql, params).raw
            },
            { discard: true }
          )
        )
    })
  })
).pipe(Layer.provide(SqliteClient.layer({ filename: ":memory:" })), Layer.orDie)
