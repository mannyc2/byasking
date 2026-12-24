import { Effect, Layer, Schema } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { CurrentPrincipal, Principal } from "@tutor/core"
import { LIVE_PRINCIPAL_HEADER } from "@tutor/learner-store/live"
import { SignedInMiddleware } from "../auth/callers.ts"
import { problem } from "../auth/request.ts"
import { OAuthServer } from "../auth/oauthServer.ts"
import { Learners } from "../services.ts"
import { needs, settle } from "./refusals.ts"

const COURSE = /^[a-z0-9][a-z0-9-]{0,63}$/
const encodePrincipal = Schema.encodeSync(Schema.fromJsonString(Principal))

const live = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest
  if (request.headers.upgrade?.toLowerCase() !== "websocket") {
    return problem(426, "upgrade_required", "Open this as a WebSocket.", { upgrade: "websocket" })
  }
  yield* needs("tutor:read")
  const courseId = new URL(request.originalUrl, "https://tutor").searchParams.get("course") ?? ""
  if (!COURSE.test(courseId)) return problem(404, "not_found", "No such course.")

  const principal = yield* CurrentPrincipal
  const headers = new Headers(request.headers)
  headers.delete("cookie")
  headers.delete("authorization")
  headers.set(LIVE_PRINCIPAL_HEADER, encodePrincipal(principal))
  const upgrade = new Request(`https://learner/live?course=${courseId}`, { method: "GET", headers })
  return yield* (yield* Learners).live(principal, HttpServerRequest.fromWeb(upgrade))
})

/**
 * GET /api/live?course=<id> as a WebSocket: a session page's live view of one course, on the web, a phone or in a
 * terminal. The learner's object holds the socket and says each time something in the course moves. It's told who is
 * calling, and never sees what they signed in with.
 */
export const LiveRoute = HttpRouter.add("GET", "/api/live", settle(live))

const home = HttpServerResponse.text("Socratic tutor. Connect your agent to /mcp.")

/** The live socket, and the OAuth library's own routes for everything that isn't ours. */
export const WebRoutes = Layer.mergeAll(
  HttpRouter.add("GET", "/", home),
  LiveRoute.pipe(Layer.provide(SignedInMiddleware.layer)),
  HttpRouter.add("*", "/api/*", problem(404, "not_found", "No such call.")),
  HttpRouter.add(
    "*",
    "/*",
    Effect.flatMap(OAuthServer, (oauth) => oauth.routes)
  )
)
