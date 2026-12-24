/**
 * The dev server: the real API on this machine, for the web app, the terminal and the phone to call. The routes, each
 * learner's object, the directory, the catalogue and billing are the Worker's own, over SQLite in memory, so it starts
 * the same every time and forgets everything when it stops. Mail, Stripe, Turnstile and the model are stood in for.
 *
 * `pnpm dev` starts it with the web app, whose dev server passes the API's paths on to it.
 */
// @effect-diagnostics-next-line nodeBuiltinImport:off -- the server Effect's own Node platform is given
import { createServer } from "node:http"
import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import * as NodeRuntime from "@effect/platform-node/NodeRuntime"
import { Config, Console, Effect } from "effect"
import { HttpServer } from "effect/http"
import { USERS } from "../directory.ts"
import { fromBrowser } from "./browser.ts"
import { enterPath } from "./signIn.ts"
import { makeDevStack } from "./stack.ts"

const serve = Effect.gen(function* () {
  const port = yield* Config.Port("TUTOR_API_PORT").pipe(Config.withDefault(5290))
  const { seeded, services, wake } = yield* makeDevStack
  return yield* Effect.gen(function* () {
    const { app, token } = yield* seeded
    yield* HttpServer.serveEffect(fromBrowser(app))
    yield* Console.log(
      `The tutor's API is on http://localhost:${port}.\n` +
        `Sign in on the web as ${USERS.ada.email}, who has courses, or ${USERS.bob.email}, who has hardly begun, or any\n` +
        `other address, which is new. No mail is sent: the form signs you in. To go straight in as Ada, open\n` +
        `${enterPath(USERS.ada.email)}\n` +
        `Ada's token, for an agent at http://localhost:${port}/mcp or for the terminal: ${token}`
    )
    return yield* wake.pipe(
      Effect.catchCause((cause) => Effect.logError("Background work failed", cause)),
      Effect.andThen(Effect.sleep("1 second")),
      Effect.forever
    )
  }).pipe(
    Effect.scoped,
    // oxlint-disable-next-line effecttsgo/strict-effect-provide -- this is the entry point, and the layers need its port
    Effect.provide([services, NodeHttpServer.layer(() => createServer(), { port, host: "127.0.0.1" })])
  )
})

NodeRuntime.runMain(serve)
