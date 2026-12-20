import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import * as Cloudflare from "@alchemy.run/cloudflare"
import { afterEach, describe, expect, it } from "@effect/vitest"
import { Context, Effect } from "effect"
import { LEARNER_MIGRATIONS, learnerMigrations } from "../src/migrations.ts"

/** Runs the capture with what Alchemy gives it in one phase: services by key, as much of each as capturing uses. */
const captured = (services: Record<string, unknown>) =>
  Effect.provideContext(
    learnerMigrations,
    Context.makeUnsafe<Effect.Services<typeof learnerMigrations>>(new Map(Object.entries(services)))
  )

/** Runs the deploy, and returns what it embeds in the Worker's bundle. */
const deploy = Effect.gen(function* () {
  const embedded: Record<string, Cloudflare.SqlMigrations> = {}
  yield* captured({
    "effect/FileSystem": {
      exists: (path: string) => Effect.sync(() => existsSync(path)),
      readDirectory: (path: string) => Effect.sync(() => readdirSync(path)),
      readFileString: (path: string) => Effect.sync(() => readFileSync(path, "utf8"))
    },
    "effect/Path": { join },
    [Cloudflare.Worker.Self.key]: {
      export: (key: string, value: { readonly snapshot: Cloudflare.SqlMigrations }) =>
        Effect.sync(() => {
          embedded[key] = value.snapshot
        })
    }
  })
  return embedded
})

const directory = process.cwd()
afterEach(() => {
  process.chdir(directory)
  globalThis.__ALCHEMY_RUNTIME__ = undefined
})

describe("the learner's migrations", () => {
  it.effect("are found by a deploy from any directory, and by the Worker it bundled", () =>
    Effect.gen(function* () {
      const here = yield* deploy
      process.chdir("/")
      const elsewhere = yield* deploy
      expect(elsewhere).toEqual(here)
      // Nothing of the machine that deployed is in the bundle.
      expect(Object.keys(here)).toEqual([expect.stringContaining(JSON.stringify(LEARNER_MIGRATIONS))])
      expect(JSON.stringify(here)).not.toContain(directory)

      // The running Worker has its bundle, and neither a disk nor a host to ask.
      globalThis.__ALCHEMY_RUNTIME__ = true
      const running = yield* captured({ "Cloudflare.SqlMigrationsRuntime": here })
      expect(running.records).toHaveLength(3)
      expect(running.records).toEqual(Object.values(here)[0]?.records)
    })
  )
})
