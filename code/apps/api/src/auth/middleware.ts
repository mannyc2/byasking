import { Context, Effect, Layer, Option } from "effect"
import { McpServer } from "effect/ai"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { covers } from "@tutor/capability"
import { isPersonalToken, TokenEdgeVerifier } from "@tutor/auth"
import {
  ClientInteraction,
  CurrentPrincipal,
  JobRunner,
  LearnerStore,
  type Principal,
  type Scope,
  toolScopes,
  TranscriptStore
} from "@tutor/core"
import { TokenId } from "@tutor/domain"
import { learnerPorts } from "@tutor/learner-store"
import { EdgeLimiter, Learners, type User, WebAccounts } from "../services.ts"
import { DirectoryMiddleware, learnerOf } from "./d1Session.ts"
import { isGrantable, OAuthServer } from "./oauthServer.ts"

export const problem = (status: number, error: string, message: string, headers: Record<string, string> = {}) =>
  HttpServerResponse.jsonUnsafe({ error, message }, { status, headers: { "cache-control": "no-store", ...headers } })

const rateLimited = problem(429, "rate_limited", "Too many requests. Retry in 60 s.", { "retry-after": "60" })
const notForApps = problem(
  403,
  "not_for_apps",
  "Connected apps can't manage the account. The learner does this on the tutor's own site."
)

/**
 * What an agent reads before it can do anything. Many ask again each time they start, so these don't count toward the
 * limit. The MCP server refuses a call whose body names another method than the header.
 */
const FREE_METHODS = new Set(["server/discover", "tools/list"])

const bearerToken = (authorization: string | undefined) =>
  Option.fromNullishOr(/^Bearer\s+(\S+)\s*$/i.exec(authorization ?? "")?.[1])

/**
 * The scope this call needs, read from Mcp-Name. A name outside ASCII arrives base64-wrapped, so a raw read would miss
 * it. The MCP server itself refuses a name that is malformed or differs from the body's.
 */
export const neededScope = (header: string | undefined): Scope | undefined => {
  const name = header === undefined ? undefined : McpServer.decodeNameHeader(header)
  return name === undefined ? undefined : toolScopes.get(name)
}

/** What each request brings to a capability: who is calling, and their own courses, jobs and transcripts. */
type Caller = CurrentPrincipal | LearnerStore | JobRunner | TranscriptStore

const callerServices = (learners: Learners["Service"], principal: Principal): Context.Context<Caller> => {
  const { jobs, store, transcripts } = learnerPorts(learners.object(principal), principal)
  return Context.make(CurrentPrincipal, principal).pipe(
    Context.add(LearnerStore, store),
    Context.add(JobRunner, jobs),
    Context.add(TranscriptStore, transcripts)
  )
}

/** Guards /mcp: who is calling, whether they're within the edge limit, and whether the token covers the tool. */
export const McpAuthMiddleware = HttpRouter.middleware<{ provides: Caller }>()(
  Effect.gen(function* () {
    const oauth = yield* OAuthServer
    const verifier = yield* TokenEdgeVerifier
    const limiter = yield* EdgeLimiter
    const learners = yield* Learners

    /**
     * A personal token's caller. The signature is checked first with no I/O, so a forged token costs nothing; then the
     * learner's own object says whether the token still stands. Neither answer is kept between requests.
     */
    const personalPrincipal = Effect.fn("McpAuth.personalPrincipal")(function* (token: string) {
      const parsed = yield* verifier.verifyEdge(token)
      if (Option.isNone(parsed)) return Option.none<Principal>()
      const { jurisdiction, learnerId } = parsed.value
      const credential = yield* learners.object(parsed.value).authenticate({ token })
      return Option.map(credential, ({ agent, scopes, tokenId }): Principal => ({
        learnerId,
        tokenId,
        client: "personal",
        agent,
        scopes,
        jurisdiction
      }))
    })

    return (effect) =>
      Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest
        const token = bearerToken(request.headers.authorization)
        const personal =
          Option.isSome(token) && isPersonalToken(token.value)
            ? yield* personalPrincipal(token.value)
            : Option.none<Principal>()

        const access = yield* oauth.authenticate(yield* Effect.orDie(HttpServerRequest.toWeb(request)), personal)
        if (access._tag === "Refused") return access.response
        const { auth, principal, respond } = access

        const counted = !FREE_METHODS.has(request.headers["mcp-method"] ?? "")
        if (counted && !(yield* limiter.allow(`${principal.learnerId}:${principal.tokenId}`))) {
          return respond(rateLimited)
        }

        const needed = neededScope(request.headers["mcp-name"])
        if (needed !== undefined && !covers(principal.scopes, needed)) {
          // The consent page can't give this scope, so a step-up would send the app there and back for ever.
          if (!isGrantable(needed)) return respond(notForApps)
          return respond(oauth.stepUp(auth, needed === "tutor:read" ? [needed] : ["tutor:read", needed]))
        }

        return respond(yield* Effect.provide(effect, callerServices(learners, principal)))
      })
  })
)

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"])

/**
 * A browser sends the sign-in cookie from any site, so a call from another site is refused before the cookie counts.
 * `Sec-Fetch-Site` is the browser's own word, which no page can change. A sibling subdomain counts as another site too.
 * A call that could change something has to show it came from here, so one that says nothing is refused.
 */
export const isCrossSite = ({ headers, method, originalUrl }: HttpServerRequest.HttpServerRequest) => {
  const site = headers["sec-fetch-site"]
  const { origin } = headers
  const sameOrigin = origin === new URL(originalUrl, "https://tutor").origin
  // Our pages send no referrer, and then the browser gives a form's origin as "null".
  if (site === "same-origin") return origin !== undefined && origin !== "null" && !sameOrigin
  if (site !== undefined && site !== "none") return true
  return SAFE_METHODS.has(method) ? origin !== undefined && !sameOrigin : !sameOrigin
}

/** The signed-in learner's principal when they act through the web app. On their own site they may do everything. */
export const webPrincipal = Effect.fn("WebAuth.webPrincipal")(function* (user: User) {
  const { jurisdiction, learnerId } = yield* learnerOf(user)
  const principal: Principal = {
    learnerId,
    tokenId: TokenId.make(`web:${learnerId}`),
    client: "web",
    agent: "web",
    scopes: ["tutor:read", "tutor:write", "tutor:manage"],
    jurisdiction
  }
  return principal
})

/** Guards the web app's calls: the signed-in learner, from the cookie. What they click counts as their answer. */
export const WebAuthMiddleware = HttpRouter.middleware<{ provides: Caller | ClientInteraction }>()(
  Effect.gen(function* () {
    const accounts = yield* WebAccounts
    const learners = yield* Learners
    const firstParty = Context.get(yield* Layer.build(ClientInteraction.firstParty), ClientInteraction)
    return (effect) =>
      Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest
        if (isCrossSite(request))
          return problem(403, "cross_origin", "This call didn't come from the tutor's own pages.")
        const user = yield* accounts.currentUser
        if (Option.isNone(user)) return problem(401, "signed_out", "Sign in to see your courses.")
        const principal = yield* webPrincipal(user.value)
        return yield* effect.pipe(
          Effect.provide(callerServices(learners, principal)),
          Effect.provideService(ClientInteraction, firstParty)
        )
      })
  })
).combine(DirectoryMiddleware)
