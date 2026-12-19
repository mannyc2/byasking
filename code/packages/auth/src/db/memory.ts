import { fileURLToPath } from "node:url"
import { Effect, Layer } from "effect"
import * as SqliteClient from "@effect/sql-sqlite-node/SqliteClient"
import * as NodeDrizzle from "drizzle-orm/effect-sqlite-node"
import { migrate } from "drizzle-orm/effect-sqlite-node/migrator"
import { AuthDb } from "./client.ts"

/** The generated migrations: the same files Alchemy applies to D1 at deploy. */
export const AUTH_MIGRATIONS_DIR = fileURLToPath(new URL("../../drizzle", import.meta.url))

/**
 * The directory on an in-memory node:sqlite database, migrated with Drizzle's migrator from {@link AUTH_MIGRATIONS_DIR}.
 * For tests and local tools only: import it by path (`@tutor/auth/db/memory`), never from the Worker.
 */
export const AuthDbMemory = Layer.effect(
  AuthDb,
  Effect.gen(function* () {
    const client = yield* SqliteClient.SqliteClient
    const db = yield* NodeDrizzle.makeWithDefaults()
    yield* migrate(db, { migrationsFolder: AUTH_MIGRATIONS_DIR }).pipe(Effect.orDie)
    return AuthDb.of({
      db,
      batch: (statements) =>
        client.withTransaction(
          Effect.forEach(
            statements,
            (s) => {
              const { sql, params } = s.toSQL()
              return client.unsafe(sql, params).raw
            },
            { discard: true }
          )
        )
    })
  })
).pipe(Layer.provide(SqliteClient.layer({ filename: ":memory:" })), Layer.orDie)
