import { Array as Arr, DateTime, Effect, Layer, Option, Schema } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { Principal } from "@tutor/core"
import { LIVE_PRINCIPAL_HEADER } from "@tutor/learner-store/live"
import { DirectoryMiddleware } from "../auth/d1Session.ts"
import { isCrossSite, problem, webPrincipal } from "../auth/middleware.ts"
import { OAuthServer } from "../auth/oauthServer.ts"
import { Learners, WebAccounts } from "../services.ts"

const COURSE = /^[a-z0-9][a-z0-9-]{0,63}$/
const encodePrincipal = Schema.encodeSync(Schema.fromJsonString(Principal))

/** GET /api/me: who is signed in here, for the page's header. A visitor who isn't gets a null, not an error. */
const me = Effect.gen(function* () {
  const user = yield* (yield* WebAccounts).currentUser
  return HttpServerResponse.jsonUnsafe(
    { email: Option.getOrNull(Option.map(user, ({ email }) => email)) },
    { headers: { "cache-control": "no-store" } }
  )
})

/**
 * GET /api/live?course=<id> as a WebSocket: the session page's live view of one course. The Worker checks the sign-in
 * cookie and the page's origin, then forwards the upgrade to the learner's object, which holds the socket and says each
 * time something in the course moves.
 */
const live = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest
  if (request.headers.upgrade?.toLowerCase() !== "websocket") {
    return problem(426, "upgrade_required", "Open this as a WebSocket.", { upgrade: "websocket" })
  }
  if (isCrossSite(request)) return problem(403, "cross_origin", "This socket wasn't opened by the session page.")
  const courseId = new URL(request.originalUrl, "https://tutor").searchParams.get("course") ?? ""
  if (!COURSE.test(courseId)) return problem(404, "not_found", "No such course.")
  const user = yield* (yield* WebAccounts).currentUser
  if (Option.isNone(user)) return problem(401, "signed_out", "Sign in to see this session.")

  const principal = yield* webPrincipal(user.value)
  const headers = new Headers(request.headers)
  headers.delete("cookie")
  headers.set(LIVE_PRINCIPAL_HEADER, encodePrincipal(principal))
  const upgrade = new Request(`https://learner/live?course=${courseId}`, { method: "GET", headers })
  return yield* (yield* Learners).live(principal, HttpServerRequest.fromWeb(upgrade))
})

/**
 * GET /api/agents: the agents that can reach this learner's courses, the latest let in first, and the address to give
 * another. An agent gets in by the consent page or with a personal token.
 */
const agents = Effect.gen(function* () {
  if (isCrossSite(yield* HttpServerRequest.HttpServerRequest)) {
    return problem(403, "cross_origin", "This call didn't come from the tutor's own pages.")
  }
  const user = yield* (yield* WebAccounts).currentUser
  if (Option.isNone(user)) return problem(401, "signed_out", "Sign in to see your agents.")
  const principal = yield* webPrincipal(user.value)
  const oauth = yield* OAuthServer
  const [granted, tokens, now] = yield* Effect.all(
    [oauth.agentsOf(user.value.id), (yield* Learners).object(principal).listCredentials({}), DateTime.now],
    { concurrency: "unbounded" }
  )
  const held = tokens.filter(({ expiresAt }) => !Option.exists(expiresAt, (end) => !DateTime.isGreaterThan(end, now)))
  // One agent can be in by both ways, or twice by one, so it stands where it was last let in.
  const latestFirst = [...granted, ...held]
    .toSorted((a, b) => DateTime.toEpochMillis(b.createdAt) - DateTime.toEpochMillis(a.createdAt))
    .map(({ agent }) => agent)
  return HttpServerResponse.jsonUnsafe(
    { agents: Arr.dedupe(latestFirst), address: oauth.address },
    { headers: { "cache-control": "no-store" } }
  )
})

const home = HttpServerResponse.text("Socratic tutor. Connect your agent to /mcp.")

/** The web app's calls that aren't tutoring capabilities, and the OAuth library's own routes for everything else. */
export const WebRoutes = Layer.mergeAll(
  HttpRouter.add("GET", "/", home),
  HttpRouter.add("GET", "/api/me", me),
  Layer.mergeAll(HttpRouter.add("GET", "/api/live", live), HttpRouter.add("GET", "/api/agents", agents)).pipe(
    Layer.provide(DirectoryMiddleware.layer)
  ),
  HttpRouter.add("*", "/api/*", problem(404, "not_found", "No such call.")),
  HttpRouter.add(
    "*",
    "/*",
    Effect.flatMap(OAuthServer, (oauth) => oauth.routes)
  )
)
