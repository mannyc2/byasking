import * as Drizzle from "@alchemy.run/drizzle/Cloudflare"
import type { SqlMigrations } from "@alchemy.run/cloudflare/Workers/SqlMigrations"
import { Effect, Layer } from "effect"
import { LearnerDb } from "./client.ts"

/**
 * Production: Drizzle over the object's own SQLite (`drizzle-orm/effect-sqlite-do`). The pending migrations, captured
 * at build time by `Cloudflare.SqlMigrations`, apply on the object's first activation after a deploy, each file
 * atomically with its history row, before any method runs.
 */
export const layerDurableObject = (migrations: SqlMigrations) =>
  Layer.effect(LearnerDb, Effect.map(Drizzle.DurableObject({ migrations }), LearnerDb.fromDatabase))
