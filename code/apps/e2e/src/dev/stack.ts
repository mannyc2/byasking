import { Clock, Console, Effect, Layer, Option } from "effect"
import { runIngests } from "../background.ts"
import { globalDatabase } from "../directory.ts"
import { outsideWorld } from "../fakes.ts"
import { nothingYet } from "@tutor/api/testing/bindings"
import { learnerObjects } from "@tutor/api/testing/learnerObjects"
import { type Outside, stackServices } from "../stackLayer.ts"
import { authorReply } from "./author.ts"
import { api, liveLearners } from "./browser.ts"
import { makeDevClock } from "./clock.ts"
import { seed } from "./seed.ts"
import { devSignIn } from "./signIn.ts"

/** Cloudflare's own key for a page under test: its check always passes. */
const TURNSTILE_TEST_KEY = "1x00000000000000000000AA"

/** What the hosted tutor says here: enough to read a reply, with nothing drawn. */
const tutorReply = (body: string) =>
  body.includes("You draw the stage")
    ? "null"
    : "Say more about that. What case would show you were wrong? (This is the dev server's stand-in for the tutor.)"

const reply = ({ body }: { readonly body: string }) => [
  { type: "text" as const, text: Option.getOrElse(authorReply(body), () => tutorReply(body)) }
]

/**
 * The stack the dev server runs: the tests' own, but on the machine's clock, with real live sockets and a sign-in a
 * browser can use. `seeded` is its API once everyone in the seed has their data, with Ada's token.
 */
export const makeDevStack = Effect.gen(function* () {
  const wall = yield* Clock.Clock
  const clock = makeDevClock(wall)
  const world = outsideWorld(reply)
  const global = globalDatabase()
  const objects = learnerObjects({ clock: clock.context, scheduler: "fsrs6" })
  const outside: Outside = {
    ...nothingYet(),
    lines: [],
    model: world.calls,
    stripe: world.stripe
  }
  const env = { TURNSTILE_SITE_KEY: TURNSTILE_TEST_KEY }
  const services = stackServices(
    { clock: clock.context, global, objects, world, outside, signedIn: new Map(), env },
    Layer.mergeAll(devSignIn(global), liveLearners(objects), Layer.succeed(Console.Console, globalThis.console))
  )
  const seeded = Effect.gen(function* () {
    const app = yield* api
    const { token } = yield* seed({ app, clock, now: wall.currentTimeMillisUnsafe(), objects })
    return { app, token }
  })

  /** What Cloudflare would wake: each learner's alarm when it's due, and an upload's ingest once it has started. */
  const wake = Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis
    const due = objects.learners().filter((id) => (objects.host(id).alarm ?? Infinity) <= now)
    yield* Effect.forEach(due, (id) => Effect.promise(() => objects.alarm(id)), { concurrency: 1 })
    yield* runIngests(outside.ingests.splice(0))
  })
  return { seeded, services, wake, dispose: Effect.promise(() => objects.dispose()) }
})
