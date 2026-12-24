/**
 * A store on an in-memory node:sqlite database, for tests and local tools only: import it by path
 * (`@tutor/d1/memory`), never from the Worker.
 */
import { Effect, Layer } from "effect"
import * as SqliteClient from "@effect/sql-sqlite-node/SqliteClient"
import * as NodeDrizzle from "drizzle-orm/effect-sqlite-node"
import { migrate } from "drizzle-orm/effect-sqlite-node/migrator"
import type { D1Store } from "./store.ts"

/** Drizzle over the `SqliteClient` at hand, migrated from the files a deploy applies to D1. */
export const make = Effect.fnUntraced(function* (migrationsFolder: string) {
  const client = yield* SqliteClient.SqliteClient
  const db = yield* NodeDrizzle.makeWithDefaults()
  yield* Effect.orDie(migrate(db, { migrationsFolder }))
  const store: D1Store = {
    db,
    batch: (statements) =>
      client.withTransaction(
        Effect.forEach(
          statements,
          (statement) => {
            const { params, sql } = statement.toSQL()
            return client.unsafe(sql, params).raw
          },
          { concurrency: 1, discard: true }
        )
      )
  }
  return store
})

/** A database of its own for each store built over it. */
export const layerClient = Layer.orDie(SqliteClient.layer({ filename: ":memory:" }))
