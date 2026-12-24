import * as Cloudflare from "@alchemy.run/cloudflare"
import { Effect } from "effect"

/** The name the migrations are embedded under. It is the same in every bundle, wherever it was built. */
export const LEARNER_MIGRATIONS = "@tutor/learner-store/drizzle"

/**
 * The learner's generated migrations, next to this file whatever directory Alchemy runs in. A deploy reads them from
 * disk and embeds them in the Worker's bundle, where the running Worker finds them.
 *
 * `Cloudflare.SqlMigrations` files them under the directory's path. A path from `import.meta.url` is one thing on the
 * machine that deploys and another in the bundle, so the deploy files them under {@link LEARNER_MIGRATIONS} instead.
 */
export const learnerMigrations = Effect.gen(function* () {
  if (globalThis.__ALCHEMY_RUNTIME__) return yield* Cloudflare.SqlMigrations(LEARNER_MIGRATIONS)
  const { fileURLToPath } = yield* Effect.promise(() => import("node:url"))
  const dir = fileURLToPath(new URL("../drizzle", import.meta.url))
  const worker = yield* Cloudflare.Worker
  const file = (key: string, value: unknown) => {
    const name = key.replace(JSON.stringify(dir), JSON.stringify(LEARNER_MIGRATIONS))
    return name === key
      ? Effect.die(`Alchemy filed the learner's migrations under ${key}, which doesn't name ${dir}`)
      : worker.export(name, value)
  }
  // The Worker is a proxy that takes any assignment for its own, one to an object made from it included. So `export` is
  // defined on the new object, never assigned.
  // SAFETY: an object that inherits everything from the Worker is one, whatever it answers for itself.
  const host = Object.create(worker, { export: { value: file } }) as typeof worker
  return yield* Cloudflare.SqlMigrations(dir).pipe(Effect.provideService(Cloudflare.Worker.Self, host))
})
