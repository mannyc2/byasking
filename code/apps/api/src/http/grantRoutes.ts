/**
 * The agents a learner has let in through the consent page, for Settings to list and revoke. Personal tokens are the
 * settings routes'; these are the OAuth grants, kept by the OAuth library under the learner's sign-in user.
 */
import { Effect, Layer, Option, Schema } from "effect"
import { HttpRouter, HttpServerResponse } from "effect/http"
import { Scope } from "@tutor/core"
import { Agent } from "@tutor/domain"
import { problem, WebAuthMiddleware } from "../auth/middleware.ts"
import { OAuthServer } from "../auth/oauthServer.ts"
import { WebAccounts } from "../services.ts"

const GrantList = Schema.Struct({
  grants: Schema.Array(
    Schema.Struct({
      grantId: Schema.String,
      agent: Agent,
      /** Where its access goes: the host the consent page named. */
      host: Schema.String,
      scopes: Schema.Array(Scope),
      lastUsedAt: Schema.NullOr(Schema.DateTimeUtc)
    })
  )
})
const encodeList = Schema.encodeEffect(Schema.toCodecJson(GrantList))

/** The sign-in user the middleware has let in: grants are theirs, not the learner's. */
const signedInUser = Effect.flatMap(WebAccounts, (accounts) => accounts.currentUser)
const signedOut = problem(401, "signed_out", "Sign in to see your connected agents.")

/** GET /api/grants: every grant that still lets an agent in, with what it may do and when it last did. */
const listGrants = Effect.gen(function* () {
  const user = yield* signedInUser
  if (Option.isNone(user)) return signedOut
  const grants = yield* (yield* OAuthServer).grantsOf(user.value.id)
  const body = yield* Effect.orDie(encodeList({ grants }))
  return HttpServerResponse.jsonUnsafe(body, { headers: { "cache-control": "no-store" } })
})

/** DELETE /api/grants/:grantId: the agent is let out at once, its tokens refused from the next call. */
const revokeGrant = Effect.gen(function* () {
  const user = yield* signedInUser
  if (Option.isNone(user)) return signedOut
  const { grantId = "" } = yield* HttpRouter.params
  const revoked = yield* (yield* OAuthServer).revokeGrant(user.value.id, grantId)
  return revoked ? HttpServerResponse.empty({ status: 204 }) : problem(404, "not_found", "No such connected agent.")
})

/** Behind the web sign-in, from the tutor's own pages only. Each answers for the signed-in user's grants alone. */
export const GrantRoutes = Layer.mergeAll(
  HttpRouter.add("GET", "/api/grants", listGrants),
  HttpRouter.add("DELETE", "/api/grants/:grantId", revokeGrant)
).pipe(Layer.provide(WebAuthMiddleware.layer))
