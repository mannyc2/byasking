import { fileURLToPath } from "node:url"
import * as MemoryStore from "@tutor/d1/memory"
import { Layer } from "effect"
import { BillingDb } from "./client.ts"

/** The generated migrations: the same files a deploy applies to D1. */
export const BILLING_MIGRATIONS_DIR = fileURLToPath(new URL("../../drizzle", import.meta.url))

/** Billing in memory, for tests and local tools only: import it by path (`@tutor/billing/db/memory`), never from the Worker. */
export const BillingDbMemory = Layer.effect(BillingDb, MemoryStore.make(BILLING_MIGRATIONS_DIR)).pipe(
  Layer.provide(MemoryStore.layerClient),
  Layer.orDie
)
