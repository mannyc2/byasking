/** Billing in memory, for tests and local tools only: import it by path (`@tutor/billing/db/memory`), never from the Worker. */
import { fileURLToPath } from "node:url"
import { fakeD1 } from "@tutor/d1/memory"
import { Effect, Layer } from "effect"
import { BillingDb } from "./client.ts"

/** A D1 of its own for each call, with the generated migrations: the same files a deploy applies. */
export const billingD1 = () => fakeD1(fileURLToPath(new URL("../../drizzle", import.meta.url)))

export const BillingDbMemory = Layer.unwrap(Effect.sync(() => BillingDb.layerD1(billingD1().d1)))
