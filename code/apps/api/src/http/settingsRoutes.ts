import { Effect, Layer, Option, Result, Schema } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { AccountDirectory, type LearnerDirectoryRow, TokenEdgeVerifier } from "@tutor/auth"
import { type Principal, Scope } from "@tutor/core"
import { LearnerPreferences, UpdateSettings } from "@tutor/core/capabilities/settings"
import { isAnthropicKey, KeyStatus } from "@tutor/core/ports/KeyVault"
import { Agent, TokenId } from "@tutor/domain"
import { accountPorts } from "@tutor/learner-store/ports"
import type { CredentialWire } from "@tutor/learner-store/rpc"
import { DirectoryMiddleware } from "../auth/d1Session.ts"
import { problem } from "../auth/middleware.ts"
import { webCaller, withStepUp } from "../auth/stepUp.ts"
import { ACCOUNT_DELETION_GRACE, LearnerAccounts } from "../background/deleteAccount.ts"
import { UnsubscribeTokens } from "../mail.ts"
import { escape, pageResponse } from "../pages.ts"
import { Learners } from "../services.ts"

const NO_STORE = { "cache-control": "no-store" }

/** Answers `value` as JSON in its schema's encoding: times as ISO strings, nothing more than the schema names. */
const send = <S extends Schema.Top & { readonly EncodingServices: never }>(schema: S, value: S["Type"], status = 200) =>
  HttpServerResponse.jsonUnsafe(Schema.encodeSync(Schema.toCodecJson(schema))(value), { status, headers: NO_STORE })

/** The request's JSON body in `schema`, or none when it isn't one. */
const bodyOf = <S extends Schema.Top & { readonly DecodingServices: never }>(schema: S) =>
  Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) =>
    Effect.match(request.json, {
      onFailure: () => Option.none<S["Type"]>(),
      onSuccess: (json) => Schema.decodeOption(schema)(json)
    })
  )

/** Runs `answer` for the signed-in learner, after the checks every settings call makes. */
const signedIn = <E, R>(answer: (principal: Principal) => Effect.Effect<HttpServerResponse.HttpServerResponse, E, R>) =>
  Effect.flatMap(webCaller, (caller) =>
    Result.isFailure(caller) ? Effect.succeed(caller.failure) : answer(caller.success.principal)
  )

const portsOf = (principal: Principal) =>
  Effect.map(LearnerAccounts, (accounts) => accountPorts(accounts.object(principal), principal))

// Settings

const getSettings = signedIn((principal) =>
  Effect.flatMap(portsOf(principal), ({ settings }) => Effect.map(settings.get, (s) => send(LearnerPreferences, s)))
)

const patchSettings = signedIn((principal) =>
  Effect.gen(function* () {
    const patch = yield* bodyOf(UpdateSettings)
    if (Option.isNone(patch)) return problem(422, "invalid_settings", "Those settings aren't ones the tutor has.")
    const { settings } = yield* portsOf(principal)
    return yield* settings.update(patch.value).pipe(
      Effect.map((updated) => send(LearnerPreferences, updated)),
      Effect.catchTag("TextRejected", (e) => Effect.succeed(problem(422, "invalid_settings", e.message)))
    )
  })
)

// Personal tokens

/** A personal token as the settings page lists it. Its secret is never here: only its prefix and last four. */
const TokenView = Schema.Struct({
  tokenId: TokenId,
  name: Schema.String,
  agent: Agent,
  prefix: Schema.String,
  lastFour: Schema.String,
  scopes: Schema.Array(Scope),
  createdAt: Schema.DateTimeUtc,
  expiresAt: Schema.NullOr(Schema.DateTimeUtc),
  lastUsedAt: Schema.NullOr(Schema.DateTimeUtc)
})
const tokenView = (c: typeof CredentialWire.Type): typeof TokenView.Type => ({
  ...c,
  expiresAt: Option.getOrNull(c.expiresAt),
  lastUsedAt: Option.getOrNull(c.lastUsedAt)
})

/** What a new personal token may be: read and write at most, since managing the account stays on these pages. */
const NewToken = Schema.Struct({
  name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxCodePoints(120)),
  agent: Schema.optionalKey(Schema.Literals(["claude_code", "claude_ai", "cursor", "chatgpt", "other"])),
  scopes: Schema.optionalKey(
    Schema.Array(Schema.Literals(["tutor:read", "tutor:write"])).check(Schema.isMinLength(1), Schema.isMaxLength(2))
  ),
  expiresInDays: Schema.optionalKey(Schema.NullOr(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 366 }))))
})
const MintedView = Schema.Struct({ ...TokenView.fields, token: Schema.String })

const listTokens = signedIn((principal) =>
  Effect.map(
    Effect.flatMap(Learners, (learners) => learners.object(principal).listCredentials({})),
    (credentials) => send(Schema.Struct({ tokens: Schema.Array(TokenView) }), { tokens: credentials.map(tokenView) })
  )
)

const mintToken = signedIn((principal) =>
  Effect.gen(function* () {
    const input = yield* bodyOf(NewToken)
    if (Option.isNone(input)) return problem(422, "invalid_token", "Give the token a name, and read or write scopes.")
    const { agent = "other", expiresInDays = 90, name, scopes = ["tutor:read", "tutor:write"] } = input.value
    const minted = yield* (yield* TokenEdgeVerifier).mint(principal)
    const credential = yield* (yield* Learners).object(principal).mintCredential({
      name,
      agent,
      scopes: [...new Set(scopes)],
      expiresInDays,
      minted: { hash: minted.hash, prefix: minted.prefix, lastFour: minted.lastFour }
    })
    // The one time the token is shown. Only its hash is kept.
    return send(MintedView, { ...tokenView(credential), token: minted.token }, 201)
  }).pipe(withStepUp("token"))
)

const revokeToken = signedIn((principal) =>
  Effect.gen(function* () {
    const tokenId = Schema.decodeUnknownOption(TokenId)((yield* HttpRouter.params).tokenId)
    const revoked = Option.isSome(tokenId)
      ? yield* (yield* Learners).object(principal).revokeCredential({ tokenId: tokenId.value })
      : false
    return revoked ? HttpServerResponse.empty({ status: 204 }) : problem(404, "not_found", "No such token.")
  })
)

// The learner's Anthropic key

const PastedKey = Schema.Struct({ key: Schema.RedactedFromValue(Schema.String) })

const keyStatus = signedIn((principal) =>
  Effect.flatMap(portsOf(principal), ({ vault }) => Effect.map(vault.keyStatus, (s) => send(KeyStatus, s)))
)

// A refused key is never echoed back, nor any part of it.
const putKey = signedIn((principal) =>
  Effect.gen(function* () {
    const pasted = yield* bodyOf(PastedKey)
    if (Option.isNone(pasted) || !isAnthropicKey(pasted.value.key)) {
      return problem(422, "invalid_key", "That isn't an Anthropic API key. Keys start with sk-ant-.")
    }
    const { vault } = yield* portsOf(principal)
    return send(KeyStatus, yield* vault.putAnthropicKey(pasted.value.key))
  }).pipe(withStepUp("key"))
)

const deleteKey = signedIn((principal) =>
  Effect.flatMap(portsOf(principal), ({ vault }) =>
    Effect.as(vault.deleteAnthropicKey, HttpServerResponse.empty({ status: 204 }))
  )
)

// Deleting the account

const AccountStatus = Schema.Struct({
  status: Schema.Literals(["active", "deleting"]),
  deleteAfter: Schema.NullOr(Schema.DateTimeUtc)
})

const statusAnswer = (row: Option.Option<Pick<LearnerDirectoryRow, "status" | "deleteAfter">>) =>
  Option.match(row, {
    onNone: () => problem(404, "not_found", "There's no account here any longer."),
    onSome: ({ deleteAfter, status }) => send(AccountStatus, { status, deleteAfter: Option.getOrNull(deleteAfter) })
  })

const accountStatus = signedIn(({ learnerId }) =>
  Effect.map(
    Effect.flatMap(AccountDirectory, (directory) => directory.findByLearnerId(learnerId)),
    statusAnswer
  )
)

const deleteAccount = signedIn(({ learnerId }) =>
  Effect.flatMap(AccountDirectory, (directory) => directory.scheduleDeletion(learnerId, ACCOUNT_DELETION_GRACE)).pipe(
    Effect.map(statusAnswer),
    withStepUp("delete")
  )
)

const undoDeletion = signedIn(({ learnerId }) =>
  Effect.map(
    Effect.flatMap(AccountDirectory, (directory) => directory.undoDeletion(learnerId)),
    statusAnswer
  )
)

// One-click unsubscribe

const notice = (title: string, message: string, status = 200) =>
  pageResponse(
    `<!doctype html><html lang="en"><meta charset="utf-8"><title>${escape(title)}</title>` +
      `<h1>${escape(title)}</h1><p>${escape(message)}</p></html>`,
    { status }
  )

/**
 * GET or POST /api/unsubscribe?token=: turns the learner's reminders off, from the link in one of them, with no sign-in.
 * Mail clients POST it (RFC 8058). The token only ever does this, so a link that is forwarded can do no more.
 */
const unsubscribe = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest
  const token = new URL(request.originalUrl, "https://tutor").searchParams.get("token") ?? ""
  const learnerId = yield* (yield* UnsubscribeTokens).verify(token)
  if (Option.isNone(learnerId)) {
    return notice("That link didn't work", "Turn reminders off in Settings instead.", 400)
  }
  const row = yield* (yield* AccountDirectory).findByLearnerId(learnerId.value)
  if (Option.isSome(row)) {
    yield* (yield* LearnerAccounts).object(row.value).updatePreferences({ nudgesEnabled: false })
  }
  return notice("Reminders are off", "You won't get review reminders by email. Turn them on again in Settings.")
})

/**
 * The settings page's calls: preferences, personal tokens, the learner's Anthropic key and deleting the account, each
 * for the signed-in learner from the tutor's own pages. Minting a token, saving a key and deleting the account also
 * need a sign-in from the last 10 minutes.
 */
export const SettingsRoutes = Layer.mergeAll(
  HttpRouter.add("GET", "/api/settings", getSettings),
  HttpRouter.add("PATCH", "/api/settings", patchSettings),
  HttpRouter.add("GET", "/api/tokens", listTokens),
  HttpRouter.add("POST", "/api/tokens", mintToken),
  HttpRouter.add("DELETE", "/api/tokens/:tokenId", revokeToken),
  HttpRouter.add("GET", "/api/keys/anthropic", keyStatus),
  HttpRouter.add("PUT", "/api/keys/anthropic", putKey),
  HttpRouter.add("DELETE", "/api/keys/anthropic", deleteKey),
  HttpRouter.add("GET", "/api/account/status", accountStatus),
  HttpRouter.add("POST", "/api/account/delete", deleteAccount),
  HttpRouter.add("POST", "/api/account/delete/undo", undoDeletion),
  HttpRouter.add("GET", "/api/unsubscribe", unsubscribe),
  HttpRouter.add("POST", "/api/unsubscribe", unsubscribe)
).pipe(Layer.provide(DirectoryMiddleware.layer))
