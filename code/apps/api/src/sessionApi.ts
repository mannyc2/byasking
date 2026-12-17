import { DateTime, Effect, Result, Schema } from "effect"
import { getSession, giveAnswer, type LearnerStore, Principal, SessionView } from "@tutor/core"
import type { User } from "./app.ts"

/**
 * The session page's two calls, on the learner's own sign-in:
 *   GET  /api/session/:courseId[?after=seq]  the course's latest session; with `after`, a long poll for a change
 *   POST /api/session/:courseId/answer       the learner's answer to the beat showing
 * They reach the store as the learner, with the web app as the client, so the event log says the answer came
 * from the page.
 */
export interface SessionApiDeps {
  readonly currentUser: (request: Request) => Promise<User | null>
  readonly timeZoneOf: (learnerId: string) => Promise<string>
  readonly storeFor: (principal: Principal) => LearnerStore["Service"]
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } })

const problem = (status: number, error: string, message: string, headers: Record<string, string> = {}) =>
  json(status, { error, message }, headers)

const encodeView = Schema.encodeSync(SessionView)

const AnswerBody = Schema.Struct({
  eventId: Schema.String,
  beatId: Schema.String,
  text: Schema.NullOr(Schema.String),
  picked: Schema.Array(Schema.String)
})
const decodeAnswerBody = Schema.decodeUnknownResult(AnswerBody)

const decodePrincipal = Schema.decodeUnknownSync(Principal)

export const webPrincipal = async (user: User, deps: Pick<SessionApiDeps, "timeZoneOf">): Promise<Principal> =>
  decodePrincipal({
    learnerId: user.id,
    tokenId: `web:${user.id}`,
    client: "web",
    agent: "web",
    scopes: ["tutor:read", "tutor:write"],
    timeZone: await deps.timeZoneOf(user.id)
  })

const ROUTE = /^\/api\/session\/([a-z0-9][a-z0-9-]{0,63})(\/answer)?$/

/** Answers a session route, or returns null for any other path. */
export const handleSessionApi = async (request: Request, deps: SessionApiDeps): Promise<Response | null> => {
  const url = new URL(request.url)
  const match = ROUTE.exec(url.pathname)
  if (match === null) return url.pathname.startsWith("/api/session/") ? problem(404, "not_found", "No such course.") : null
  const courseId = match[1]!
  const answering = match[2] !== undefined

  const user = await deps.currentUser(request)
  if (user === null) return problem(401, "signed_out", "Sign in to see this session.")
  const store = deps.storeFor(await webPrincipal(user, deps))

  if (!answering) {
    if (request.method !== "GET") return problem(405, "method_not_allowed", "Use GET.", { allow: "GET" })
    const after = url.searchParams.get("after")
    const afterSeq = after !== null && /^\d{1,15}$/.test(after) ? Number(after) : undefined
    const input = afterSeq === undefined ? { courseId } : { courseId, afterSeq, waitSeconds: 20 }
    const result = await Effect.runPromise(Effect.result(store.call(getSession, input as any)))
    if (Result.isFailure(result)) return problem(404, "unknown_course", "You aren't enrolled in this course.")
    return json(200, encodeView(result.success))
  }

  if (request.method !== "POST") return problem(405, "method_not_allowed", "Use POST.", { allow: "POST" })
  // The page posts JSON from its own origin. A form from another site can't set this content type, and the
  // origin check stops any request a browser marks as cross-site.
  const origin = request.headers.get("origin")
  if (origin !== null && origin !== url.origin) return problem(403, "cross_origin", "This answer didn't come from the session page.")
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return problem(403, "cross_origin", "This answer didn't come from the session page.")
  }
  if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) {
    return problem(415, "unsupported_media_type", "Send the answer as JSON.")
  }
  const body = decodeAnswerBody(await request.json().catch(() => null))
  if (Result.isFailure(body)) return problem(400, "bad_request", "The answer is missing a field.")
  const input = Schema.decodeUnknownResult(giveAnswer.input)({ courseId, ...body.success })
  if (Result.isFailure(input)) return problem(400, "bad_request", "The answer is missing a field.")
  const result = await Effect.runPromise(Effect.result(store.call(giveAnswer, input.success as any)))
  if (Result.isSuccess(result)) return json(200, { at: DateTime.formatIso(result.success.at) })
  const e = result.failure as { readonly _tag: string } & Record<string, any>
  switch (e._tag) {
    case "AnswerRejected":
      return problem(422, "answer_rejected", e.reason)
    case "NoBeatShowing":
      return problem(409, "not_showing", "The tutor has moved on from this question.")
    case "UnknownCourse":
      return problem(404, "unknown_course", "You aren't enrolled in this course.")
    case "RateLimited":
      return problem(429, "rate_limited", `Too many answers at once. Try again in ${e.retryInSeconds} s.`, {
        "retry-after": String(e.retryInSeconds)
      })
    case "IdempotencyConflict":
      return problem(409, "conflict", "This answer was already sent with other words.")
    default:
      return problem(400, "bad_request", "The answer wasn't taken.")
  }
}
