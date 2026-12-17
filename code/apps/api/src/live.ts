import { Schema } from "effect"
import { Principal } from "@tutor/core"
import { LIVE_PRINCIPAL_HEADER } from "@tutor/learner-store/live"
import type { User } from "./app.ts"
import { type SessionApiDeps, webPrincipal } from "./sessionApi.ts"

/**
 * GET /api/live?course=<id> as a WebSocket: the session page's live view of one course. The Worker checks the
 * sign-in cookie and the page's origin, then forwards the upgrade to the learner's object, which holds the
 * socket and sends the course's view each time the store moves.
 */
export interface LiveDeps extends Pick<SessionApiDeps, "currentUser" | "timeZoneOf"> {
  /** Forwards the upgrade to the learner's object and returns its answer, a 101 with the socket. */
  readonly live?: (learnerId: string, request: Request) => Promise<Response>
}

const COURSE = /^[a-z0-9][a-z0-9-]{0,63}$/
const encodePrincipal = Schema.encodeSync(Principal)

const problem = (status: number, error: string, message: string) =>
  Response.json({ error, message }, { status, headers: { "cache-control": "no-store" } })

/** Answers /api/live, or returns null for any other path. */
export const handleLive = async (request: Request, deps: LiveDeps): Promise<Response | null> => {
  const url = new URL(request.url)
  if (url.pathname !== "/api/live") return null
  if (request.method !== "GET" || (request.headers.get("upgrade") ?? "").toLowerCase() !== "websocket") {
    return problem(426, "upgrade_required", "Open this as a WebSocket.")
  }
  // A browser sends the sign-in cookie with a WebSocket from any site, so only the session page's own origin
  // may open one.
  const origin = request.headers.get("origin")
  if ((origin !== null && origin !== url.origin) || request.headers.get("sec-fetch-site") === "cross-site") {
    return problem(403, "cross_origin", "This socket wasn't opened by the session page.")
  }
  const courseId = url.searchParams.get("course") ?? ""
  if (!COURSE.test(courseId)) return problem(404, "not_found", "No such course.")

  const user: User | null = await deps.currentUser(request)
  if (user === null) return problem(401, "signed_out", "Sign in to see this session.")
  if (deps.live === undefined) return problem(501, "not_available", "The live view isn't available here.")
  const principal = await webPrincipal(user, deps)

  const headers = new Headers(request.headers)
  headers.delete("cookie")
  headers.set(LIVE_PRINCIPAL_HEADER, JSON.stringify(encodePrincipal(principal)))
  const forwarded = new Request(`https://learner/live?course=${courseId}`, { method: "GET", headers })
  return deps.live(user.id, forwarded)
}
