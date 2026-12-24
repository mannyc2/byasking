import { Effect, Option, Redacted } from "effect"
import { McpServer } from "effect/ai"
import { HttpRouter, HttpServerRequest } from "effect/http"
import { covers } from "@tutor/capability"
import { type Scope, toolScopes } from "@tutor/core"
import { EdgeLimiter } from "../services.ts"
import { personalTokens } from "./callers.ts"
import { type LearnerServices, learnerServices } from "./learnerServices.ts"
import { isGrantable, OAuthServer } from "./oauthServer.ts"
import { bearerOf, problem } from "./request.ts"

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

/**
 * The scope this call needs, read from Mcp-Name. A name outside ASCII arrives base64-wrapped, so a raw read would miss
 * it. The MCP server itself refuses a name that is malformed or differs from the body's.
 */
export const neededScope = (header: string | undefined): Scope | undefined => {
  const name = header === undefined ? undefined : McpServer.decodeNameHeader(header)
  return name === undefined ? undefined : toolScopes.get(name)
}

/** Guards /mcp: who is calling, whether they're within the edge limit, and whether the token covers the tool. */
export const McpAuthMiddleware = HttpRouter.middleware<{ provides: LearnerServices }>()(
  Effect.gen(function* () {
    const oauth = yield* OAuthServer
    const limiter = yield* EdgeLimiter
    const verify = yield* personalTokens
    const servicesOf = yield* learnerServices

    /** The learner's own app may manage the account with its token. An agent that got hold of one still may not. */
    const personalPrincipal = (token: Redacted.Redacted<string>) =>
      Effect.map(
        verify(Redacted.value(token)),
        Option.map(({ principal }) => ({ ...principal, scopes: principal.scopes.filter(isGrantable) }))
      )

    return (effect) =>
      Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest
        const personal = yield* Option.match(bearerOf(request), {
          onNone: () => Effect.succeedNone,
          onSome: personalPrincipal
        })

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

        return respond(yield* Effect.provide(effect, servicesOf(principal)))
      })
  })
)
