import { fileURLToPath } from "node:url"
import { Effect, Layer } from "effect"
import * as SqliteClient from "@effect/sql-sqlite-node/SqliteClient"
import * as NodeDrizzle from "drizzle-orm/effect-sqlite-node"
import { migrate } from "drizzle-orm/effect-sqlite-node/migrator"
import { BillingDb } from "./client.ts"

/** The generated migrations: the same files that are applied to D1 at deploy. */
export const BILLING_MIGRATIONS_DIR = fileURLToPath(new URL("../../drizzle", import.meta.url))

/**
 * Billing on an in-memory node:sqlite database, migrated from {@link BILLING_MIGRATIONS_DIR}. For tests and local tools
 * only: import it by path (`@tutor/billing/db/memory`), never from the Worker.
 */
export const BillingDbMemory = Layer.effect(
  BillingDb,
  Effect.gen(function* () {
    const client = yield* SqliteClient.SqliteClient
    const db = yield* NodeDrizzle.makeWithDefaults()
    yield* migrate(db, { migrationsFolder: BILLING_MIGRATIONS_DIR }).pipe(Effect.orDie)
    return BillingDb.of({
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
