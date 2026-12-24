import { fileURLToPath } from "node:url"
import * as MemoryStore from "@tutor/d1/memory"
import { Layer } from "effect"
import { AuthDb } from "./client.ts"

/** The generated migrations: the same files a deploy applies to D1. */
export const AUTH_MIGRATIONS_DIR = fileURLToPath(new URL("../../drizzle", import.meta.url))

/** The directory in memory, for tests and local tools only: import it by path (`@tutor/auth/db/memory`), never from the Worker. */
export const AuthDbMemory = Layer.effect(AuthDb, MemoryStore.make(AUTH_MIGRATIONS_DIR)).pipe(
  Layer.provide(MemoryStore.layerClient),
  Layer.orDie
)
