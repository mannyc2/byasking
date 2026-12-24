/** Settings for personal tokens. All but the view. */
import type { TokenList } from "@tutor/core/capabilities/tokens"
import { TokenId } from "@tutor/domain"
import { tokenAccess, type TokenRow, tokenScopes } from "@tutor/ui/account/logic"
import { type DateTime, Effect, Redacted, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { GetTokens } from "./reads.ts"
import { CreateToken, RevokeToken } from "./settings.ts"
import { notRevoking, Revoking, revokeState, type SettingsHost, settingsProps, without } from "./settingsHost.ts"

/** What a new token may do: see, or see and record. */
const TokenScope = Schema.Literals(["read", "write"])

export const TokensMessage = UiSchema.TaggedEnum({
  PressedMake: {},
  PressedClose: {},
  TypedName: { name: Schema.String },
  PickedScope: { scope: TokenScope },
  PressedCreate: {},
  Created: { secret: Schema.Redacted(Schema.String) },
  FailedCreate: { error: Schema.String },
  NeedsSignIn: {},
  /** Signed in again, or not now: either way it's back to the form as it was typed. */
  LeftSignIn: {},
  PressedCopy: {},
  Copied: {},
  PressedDismiss: {},
  PressedRevoke: { key: Schema.String },
  PressedConfirm: {},
  PressedCancel: {},
  Revoked: { key: Schema.String },
  FailedRevoke: { error: Schema.String },
  PressedRetry: {}
})

const Making = Schema.TaggedUnion({
  Idle: {},
  Creating: {},
  ShownOnce: { secret: Schema.Redacted(Schema.String) },
  Dismissed: {}
})

const TokensModel = Schema.Struct({
  ...Revoking,
  /** The dialog that makes one is open, on a host that has one. */
  making: Schema.Boolean,
  state: Making,
  /** What's typed, and once a token is made, its name, for the line that shows its secret. */
  name: Schema.String,
  scope: TokenScope,
  copied: Schema.Boolean,
  /** The sign-in is too old to make a token with. */
  stale: Schema.Boolean,
  /** Why the last token wasn't made. */
  createError: Schema.NullOr(Schema.String)
})

const ReadTokens = Command.make("ReadTokensAgain", {}, () => Effect.as(GetTokens.invalidate(), Component.noop))

/** The server takes no longer name. */
const LONGEST_NAME = 120

/**
 * Personal tokens for scripts and agents without a sign-in. A new one's secret shows once. Each host copies it its own
 * way: it handles `PressedCopy`, with `secretOf`.
 */
export const tokensLogic = (host: SettingsHost) =>
  Component.define({
    name: "TokensSection",
    props: settingsProps,
    model: TokensModel,
    message: TokensMessage,
    queries: { tokens: { query: GetTokens, args: () => ({}) } }
  }).logic({
    init: () => ({
      ...notRevoking,
      making: false,
      state: Making.cases.Idle.make({}),
      name: "",
      scope: "read",
      copied: false,
      stale: false,
      createError: null
    }),
    update: {
      PressedMake: ($) =>
        $.evolve({ making: true, state: Making.cases.Idle.make({}), name: "", stale: false, createError: null }),
      PressedClose: ($) => ($.model.state._tag === "Creating" ? $.model : $.evolve({ making: false })),
      // Typing a new name starts a new token: the last secret is gone.
      TypedName: ($, { name }) =>
        $.evolve({
          name: name.slice(0, LONGEST_NAME),
          state: $.model.state._tag === "Dismissed" ? Making.cases.Idle.make({}) : $.model.state
        }),
      PickedScope: ($, { scope }) => $.evolve({ scope }),
      PressedCreate: ($) => {
        const name = $.model.name.trim()
        const { site } = $.props
        if (name === "" || $.model.state._tag === "Creating") return $.model
        return $.evolve({ state: Making.cases.Creating.make({}), createError: null, stale: false }).run(
          CreateToken.make({ name, scopes: tokenScopes[$.model.scope] }).pipe(
            Command.match({
              onSuccess: ({ token }) => TokensMessage.Created({ secret: Redacted.make(token) }),
              onFailure: (error) =>
                host.stale(error)
                  ? TokensMessage.NeedsSignIn()
                  : TokensMessage.FailedCreate({
                      error: host.failed(error, {
                        tab: "connections",
                        what: "The token",
                        said: "No token was made. Try again.",
                        site
                      })
                    })
            })
          )
        )
      },
      Created: ($, { secret }) => $.evolve({ state: Making.cases.ShownOnce.make({ secret }), copied: false }),
      FailedCreate: ($, { error }) => $.evolve({ state: Making.cases.Idle.make({}), createError: error }),
      NeedsSignIn: ($) => $.evolve({ state: Making.cases.Idle.make({}), stale: true }),
      LeftSignIn: ($) => $.evolve({ stale: false }),
      PressedCopy: ($) => $.model,
      Copied: ($) => $.evolve({ copied: true }),
      // The secret is shown under the token's name, so the name is cleared with it.
      PressedDismiss: ($) =>
        $.evolve({ making: false, state: Making.cases.Dismissed.make({}), name: "", copied: false }),
      PressedRevoke: ($, { key }) => $.evolve({ confirming: key, error: null }),
      PressedCancel: ($) => $.evolve({ confirming: null }),
      PressedConfirm: ($) => {
        const key = $.model.confirming
        const { site } = $.props
        if (key === null || $.model.revoking.includes(key)) return $.model
        return $.evolve({ revoking: [...$.model.revoking, key], error: null }).run(
          RevokeToken.make({ tokenId: TokenId.make(key) }).pipe(
            Command.match({
              onSuccess: () => TokensMessage.Revoked({ key }),
              onFailure: (error) =>
                error.status === 404
                  ? TokensMessage.Revoked({ key })
                  : TokensMessage.FailedRevoke({
                      error: host.failed(error, {
                        tab: "connections",
                        said: "The token wasn't revoked. Try again.",
                        site
                      })
                    })
            })
          )
        )
      },
      Revoked: ($, { key }) =>
        $.evolve({
          confirming: null,
          revoking: without($.model.revoking, key),
          revoked: [...$.model.revoked, key]
        }),
      FailedRevoke: ($, { error }) => $.evolve({ error, revoking: [] }),
      PressedRetry: ($) => $.run(ReadTokens.make())
    }
  })

/** The secret on screen, while it's on screen. */
export const secretOf = ({ state }: { readonly state: typeof Making.Type }) =>
  state._tag === "ShownOnce" ? state.secret : undefined

/** `error` is only a revoke's: `createError` is said by the form. */
export const tokensParts = (model: typeof TokensModel.Type, now: DateTime.Zoned, { tokens }: TokenList) => ({
  key: "tokens",
  now,
  state: model.state,
  name: model.name,
  scope: model.scope,
  copied: model.copied,
  tokens: tokens.map(({ createdAt, lastFour, lastUsedAt, name, scopes, tokenId }): TokenRow => ({
    key: tokenId,
    name,
    lastFour,
    scope: tokenAccess(scopes),
    created: createdAt,
    lastUsed: lastUsedAt,
    state: revokeState(model, tokenId)
  })),
  confirming: model.confirming,
  error: model.error ?? undefined,
  onName: (name: string) => TokensMessage.TypedName({ name }),
  onScope: (scope: typeof TokenScope.Type) => TokensMessage.PickedScope({ scope }),
  onCreate: TokensMessage.PressedCreate(),
  onCopy: TokensMessage.PressedCopy(),
  onDismiss: TokensMessage.PressedDismiss(),
  onRevoke: (key: string) => TokensMessage.PressedRevoke({ key }),
  onConfirm: TokensMessage.PressedConfirm(),
  onCancel: TokensMessage.PressedCancel()
})
