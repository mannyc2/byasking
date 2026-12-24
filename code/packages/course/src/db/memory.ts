import { fileURLToPath } from "node:url"
import * as MemoryStore from "@tutor/d1/memory"
import { Layer } from "effect"
import { CourseDb } from "./client.ts"

/** The generated migrations: the same files a deploy applies to D1. */
export const COURSE_MIGRATIONS_DIR = fileURLToPath(new URL("../../drizzle", import.meta.url))

/** The catalogue in memory, for tests and local tools only: import it by path (`@tutor/course/db/memory`), never from the Worker. */
export const CourseDbMemory = Layer.effect(CourseDb, MemoryStore.make(COURSE_MIGRATIONS_DIR)).pipe(
  Layer.provide(MemoryStore.layerClient),
  Layer.orDie
)
