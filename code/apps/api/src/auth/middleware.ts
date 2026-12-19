import { Effect, Option } from "effect"
import { McpServer } from "effect/ai"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { covers } from "@tutor/capability"
import { contractByName, CurrentPrincipal, LearnerStore } from "@tutor/core"
import { TokenId } from "@tutor/domain"
import { EdgeLimiter, Learners, type User, WebAccounts } from "../services.ts"
import { AccountDirectory, isPersonalToken, LearnerCredentials, makePrincipal, TokenEdgeVerifier } from "../v3Bridge.ts"
import { DirectoryMiddleware } from "./d1Session.ts"
import { OAuthServer, type Scope } from "./oauthServer.ts"

export const problem = (status: number, error: string, message: string, headers: Record<string, string> = {}) =>
  HttpServerResponse.jsonUnsafe({ error, message }, { status, headers: { "cache-control": "no-store", ...headers } })

const rateLimited = problem(429, "rate_limited", "Too many requests. Retry in 60 s.", { "retry-after": "60" })

const bearerToken = (authorization: string | undefined) =>
  Option.fromNullishOr(/^Bearer\s+(\S+)\s*$/i.exec(authorization ?? "")?.[1])

/**
 * The scope this call needs, read from Mcp-Name. A name outside ASCII arrives base64-wrapped, so a raw read would miss
 * it. The MCP server itself refuses a name that is malformed or differs from the body's.
 */
export const neededScope = (header: string | undefined): Scope | undefined => {
  const name = header === undefined ? undefined : McpServer.decodeNameHeader(header)
  return name === undefined ? undefined : contractByName.get(name)?.scope
}

/** Guards /mcp: who is calling, whether they're within the edge limit, and whether the token covers the tool. */
export const McpAuthMiddleware = HttpRouter.middleware<{ provides: CurrentPrincipal | LearnerStore }>()(
  Effect.gen(function*() {
    const oauth = yield* OAuthServer
    const verifier = yield* TokenEdgeVerifier
    const credentials = yield* LearnerCredentials
    const limiter = yield* EdgeLimiter
    const learners = yield* Learners

    /**
     * A personal token's caller. The signature is checked first with no I/O, so a forged token costs nothing; then the
     * learner's own object says whether the token still stands. Neither answer is kept between requests.
     */
    const personalPrincipal = Effect.fn("McpAuth.personalPrincipal")(function*(token: string) {
      const parsed = yield* verifier.verifyEdge(token)
      if (Option.isNone(parsed)) return Option.none()
      const { jurisdiction, learnerId } = parsed.value
      const credential = yield* credentials.authenticate(parsed.value)
      return Option.map(credential, (c) => makePrincipal({ ...c, learnerId, jurisdiction, client: "personal" }))
    })

    return (effect) =>
      Effect.gen(function*() {
        const request = yield* HttpServerRequest.HttpServerRequest
        const token = bearerToken(request.headers.authorization)
        const personal = Option.isSome(token) && isPersonalToken(token.value)
          ? yield* personalPrincipal(token.value)
          : Option.none()

        const access = yield* oauth.authenticate(yield* Effect.orDie(HttpServerRequest.toWeb(request)), personal)
        if (access._tag === "Refused") return access.response
        const { auth, principal, respond } = access

        if (!(yield* limiter.allow(`${principal.learnerId}:${principal.tokenId}`))) return respond(rateLimited)

        const needed = neededScope(request.headers["mcp-name"])
        if (needed !== undefined && !covers(principal.scopes, needed)) {
          return respond(oauth.stepUp(auth, needed === "tutor:read" ? [needed] : ["tutor:read", needed]))
        }

        return respond(yield* effect.pipe(
          Effect.provideService(CurrentPrincipal, principal),
          Effect.provideService(LearnerStore, learners.store(principal))
        ))
      })
  })
)

/** A browser sends the sign-in cookie from any site, so a call from another site is refused before the cookie counts. */
export const isCrossSite = ({ headers, originalUrl }: HttpServerRequest.HttpServerRequest) =>
  headers["sec-fetch-site"] === "cross-site" ||
  (headers.origin !== undefined && headers.origin !== new URL(originalUrl, "https://tutor").origin)

/** The signed-in learner's principal when they act through the web app. */
export const webPrincipal = Effect.fn("WebAuth.webPrincipal")(function*(user: User) {
  const directory = yield* AccountDirectory
  const known = yield* directory.findByUserId(user.id)
  const row = Option.isSome(known) ? known.value : yield* directory.ensureLearner(user)
  return makePrincipal({
    ...row,
    tokenId: TokenId.make(`web:${row.learnerId}`),
    client: "web",
    agent: "web",
    scopes: ["tutor:read", "tutor:write"]
  })
})

/** Guards the web app's calls: the signed-in learner, from the cookie. */
export const WebAuthMiddleware = HttpRouter.middleware<{ provides: CurrentPrincipal | LearnerStore }>()(
  Effect.gen(function*() {
    const accounts = yield* WebAccounts
    const learners = yield* Learners
    return (effect) =>
      Effect.gen(function*() {
        const request = yield* HttpServerRequest.HttpServerRequest
        if (isCrossSite(request)) return problem(403, "cross_origin", "This call didn't come from the tutor's own pages.")
        const user = yield* accounts.currentUser
        if (Option.isNone(user)) return problem(401, "signed_out", "Sign in to see your courses.")
        const principal = yield* webPrincipal(user.value)
        return yield* effect.pipe(
          Effect.provideService(CurrentPrincipal, principal),
          Effect.provideService(LearnerStore, learners.store(principal))
        )
      })
  })
).combine(DirectoryMiddleware)
