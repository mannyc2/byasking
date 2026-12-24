/** The directory in memory, for tests and local tools only: import it by path (`@tutor/auth/db/memory`), never from the Worker. */
import { fileURLToPath } from "node:url"
import { fakeD1 } from "@tutor/d1/memory"
import { Effect, Layer } from "effect"
import { AuthDb } from "./client.ts"

/** A D1 of its own for each call, with the generated migrations: the same files a deploy applies. */
export const directoryD1 = () => fakeD1(fileURLToPath(new URL("../../drizzle", import.meta.url)))

export const AuthDbMemory = Layer.unwrap(Effect.sync(() => AuthDb.layerD1(directoryD1().d1)))
