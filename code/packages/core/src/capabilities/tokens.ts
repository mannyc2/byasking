import { Context, Effect, Layer, Schema } from "effect"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import { defineContract, NoInput } from "@tutor/capability"
import { Agent, TokenId } from "@tutor/domain"
import { Declared, UnknownToken } from "../declared.ts"
import { Scope } from "../principal.ts"
import { afterSignIn, RecentSignIn } from "../signIn.ts"
import { Instant } from "../views.ts"

/** A personal token as a list shows it. Its secret is never here: only its prefix and last four characters. */
export const TokenView = Schema.Struct({
  tokenId: TokenId,
  name: Schema.String,
  agent: Agent,
  prefix: Schema.String,
  lastFour: Schema.String,
  scopes: Schema.Array(Scope),
  createdAt: Instant,
  /** Null for one that lasts until it's revoked. */
  expiresAt: Schema.NullOr(Instant),
  lastUsedAt: Schema.NullOr(Instant)
})
export type TokenView = typeof TokenView.Type

export const TokenList = Schema.Struct({ tokens: Schema.Array(TokenView) })
export type TokenList = typeof TokenList.Type

/** What a personal token may do: read and write at most, since managing the account takes the learner themselves. */
export const TokenScope = Schema.Literals(["tutor:read", "tutor:write"])
export type TokenScope = typeof TokenScope.Type

export const NewToken = Schema.Struct({
  name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxCodePoints(120)),
  /** Which agent it is for, when the learner says. */
  agent: Schema.optionalKey(Agent.pick(["claude_code", "claude_ai", "cursor", "chatgpt", "other"])),
  // Always said out loud: a token that could do more than its page showed would be worse than none.
  scopes: Schema.Array(TokenScope).check(Schema.isMinLength(1), Schema.isMaxLength(2)),
  /** Null for a token that lasts until it's revoked. Left out, it lasts 90 days. */
  expiresInDays: Schema.optionalKey(Schema.NullOr(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 366 }))))
})
export type NewToken = typeof NewToken.Type

/** A token just made. This is the one time its secret is shown: only its hash is kept. */
export const MintedToken = Schema.Struct({ ...TokenView.fields, token: Schema.String })
export type MintedToken = typeof MintedToken.Type

/** The caller's own personal tokens. */
export class PersonalTokens extends Context.Service<
  PersonalTokens,
  {
    readonly list: Effect.Effect<ReadonlyArray<TokenView>>
    readonly mint: (token: NewToken) => Effect.Effect<MintedToken>
    /** Whether there was one to revoke. */
    readonly revoke: (tokenId: TokenId) => Effect.Effect<boolean>
    /** Ends the token this call came with. A call from our own pages came with a cookie, and leaves it alone. */
    readonly revokeCurrent: Effect.Effect<void>
  }
>()("@tutor/core/capabilities/tokens/PersonalTokens") {}

export const listTokens = defineContract("list_tokens", {
  description: "The learner's personal tokens, without their secrets.",
  scope: "tutor:manage",
  input: NoInput,
  output: TokenList,
  errors: [],
  annotations: { title: "List tokens", readOnly: true, idempotent: true },
  dependencies: [PersonalTokens],
  http: { method: "GET", path: "/api/tokens" }
})

export const createToken = defineContract("create_token", {
  description: "Make a personal token for an agent. The answer holds its secret, once. It needs a recent sign-in.",
  scope: "tutor:manage",
  input: NewToken,
  output: MintedToken.pipe(HttpApiSchema.status(201)),
  errors: [Declared.StepUpRequired],
  annotations: { title: "Make a token", readOnly: false, destructive: false, idempotent: false },
  dependencies: [PersonalTokens, RecentSignIn],
  http: { method: "POST", path: "/api/tokens" }
})

export const revokeToken = defineContract("revoke_token", {
  description: "Revoke a personal token. Whatever holds it is refused from its next call.",
  scope: "tutor:manage",
  input: Schema.Struct({ tokenId: TokenId }),
  output: HttpApiSchema.NoContent,
  errors: [Declared.UnknownToken],
  annotations: { title: "Revoke a token", readOnly: false, destructive: true, idempotent: true },
  dependencies: [PersonalTokens],
  http: { method: "DELETE", path: "/api/tokens/:tokenId" }
})

export const signOut = defineContract("sign_out", {
  description: "End the token this call came with, so a device that signs out leaves nothing behind that still works.",
  scope: "tutor:read",
  input: NoInput,
  output: HttpApiSchema.NoContent,
  errors: [],
  annotations: { title: "Sign out", readOnly: false, destructive: true, idempotent: true },
  dependencies: [PersonalTokens],
  http: { method: "POST", path: "/api/sign-out" }
})

export const Tokens = Layer.mergeAll(
  listTokens.layer(() =>
    Effect.map(
      PersonalTokens.use((own) => own.list),
      (tokens) => ({ tokens })
    )
  ),
  createToken.layer((token) => afterSignIn("token")(PersonalTokens.use((own) => own.mint(token)))),
  revokeToken.layer(({ tokenId }) =>
    Effect.flatMap(
      PersonalTokens.use((own) => own.revoke(tokenId)),
      (revoked) => (revoked ? Effect.void : Effect.fail(new UnknownToken({ tokenId })))
    )
  ),
  signOut.layer(() => PersonalTokens.use((own) => own.revokeCurrent))
)
