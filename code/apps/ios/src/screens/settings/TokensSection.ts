/**
 * Personal tokens for scripts and agents without a sign-in. A new one's
 * secret shows once; Copy hands it to the share sheet, whose first action is
 * Copy, and nothing else on the phone keeps it.
 */
import { Native } from "@effect/ui-native"
import { Share } from "@effect/ui-native/kit"
import type { TokenRow } from "@tutor/ui/account/logic"
import { Text } from "@tutor/design-system/native"
import { Tokens } from "@tutor/ui/account/native"
import { Effect, Redacted, Result, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { CreateToken, RevokeToken, SettingsLive } from "../../services/settings.ts"
import { GetTokens, scopeOf, TokenScope, type TokenList } from "../../services/settingsApi.ts"
import { failedWords, Loaded } from "./common.ts"

const TokensMessage = UiSchema.TaggedEnum({
  TypedName: { name: Schema.String },
  PickedScope: { scope: TokenScope },
  PressedCreate: {},
  Created: { name: Schema.String, secret: Schema.Redacted(Schema.String) },
  PressedCopy: {},
  Copied: {},
  PressedDismiss: {},
  PressedRevoke: { key: Schema.String },
  PressedConfirm: {},
  PressedCancel: {},
  Revoked: { key: Schema.String },
  Failed: { error: Schema.String },
  FailedCreate: { error: Schema.String },
  PressedRetry: {}
})

const TokensState = Schema.TaggedUnion({
  Idle: {},
  Creating: {},
  ShownOnce: { secret: Schema.Redacted(Schema.String) },
  Dismissed: {}
})

const ReadAgain = Command.make("ReadTokensAgain", {}, () => Effect.as(GetTokens.invalidate(), Component.noop))

/** The share sheet, with the secret as its text. Shared counts as copied; dismissed leaves it on screen. */
const shareSecret = (secret: Redacted.Redacted<string>) =>
  Share.Share.make({ message: Redacted.value(secret), title: "Your new token" }).pipe(
    Command.map((shared) =>
      Result.isSuccess(shared) && shared.success.action === "shared" ? TokensMessage.Copied() : Component.noop
    )
  )

const rowsOf = ({ tokens }: TokenList, revoking: ReadonlyArray<string>, revoked: ReadonlyArray<string>) =>
  tokens.map((token): TokenRow => ({
    key: token.tokenId,
    name: token.name,
    lastFour: token.lastFour,
    scope: scopeOf(token),
    created: token.createdAt,
    lastUsed: token.lastUsedAt,
    state: revoked.includes(token.tokenId) ? "Revoked" : revoking.includes(token.tokenId) ? "Revoking" : "Active"
  }))

export const TokensSection = Native.component({
  name: "TokensSection",
  props: Schema.Struct({ now: Schema.DateTimeZoned }),
  model: Schema.Struct({
    state: TokensState,
    /** What's typed, and once a token is made, its name, for the line that shows its secret. */
    name: Schema.String,
    scope: TokenScope,
    copied: Schema.Boolean,
    confirming: Schema.NullOr(Schema.String),
    revoking: Schema.Array(Schema.String),
    revoked: Schema.Array(Schema.String),
    error: Schema.NullOr(Schema.String),
    /** Why the last token wasn't made. The surface shows only a revoke's failure, in its dialog. */
    createError: Schema.NullOr(Schema.String)
  }),
  message: TokensMessage,
  queries: { tokens: { query: GetTokens, args: () => ({}) } }
})
  .make({
    init: () => ({
      state: TokensState.cases.Idle.make({}),
      name: "",
      scope: "read",
      copied: false,
      confirming: null,
      revoking: [],
      revoked: [],
      error: null,
      createError: null
    }),
    update: {
      TypedName: ($, { name }) =>
        $.evolve({
          name,
          // Typing a new name starts a new token: the last secret is gone.
          state: $.model.state._tag === "Dismissed" ? TokensState.cases.Idle.make({}) : $.model.state
        }),
      PickedScope: ($, { scope }) => $.evolve({ scope }),
      PressedCreate: ($) => {
        const name = $.model.name.trim()
        if (name === "" || $.model.state._tag === "Creating") return $.model
        return $.evolve({ state: TokensState.cases.Creating.make({}), createError: null }).run(
          CreateToken.make({ name, scope: $.model.scope }).pipe(
            Command.match({
              onSuccess: ({ token }) => TokensMessage.Created({ name, secret: Redacted.make(token) }),
              onFailure: ({ status }) => TokensMessage.FailedCreate({ error: failedWords(status, "The token") })
            })
          )
        )
      },
      Created: ($, { name, secret }) =>
        $.evolve({ state: TokensState.cases.ShownOnce.make({ secret }), name, copied: false }),
      PressedCopy: ($) => ($.model.state._tag === "ShownOnce" ? $.run(shareSecret($.model.state.secret)) : $.model),
      Copied: ($) => $.evolve({ copied: true }),
      // The secret leaves the screen, and the model, for good.
      PressedDismiss: ($) => $.evolve({ state: TokensState.cases.Dismissed.make({}), name: "", copied: false }),
      PressedRevoke: ($, { key }) => $.evolve({ confirming: key, error: null }),
      PressedCancel: ($) => $.evolve({ confirming: null }),
      PressedConfirm: ($) => {
        const key = $.model.confirming
        if (key === null) return $.model
        return $.evolve({ revoking: [...$.model.revoking, key] }).run(
          RevokeToken.make({ tokenId: key }).pipe(
            Command.match({
              onSuccess: () => TokensMessage.Revoked({ key }),
              onFailure: ({ status }) => TokensMessage.Failed({ error: failedWords(status, "Tokens") })
            })
          )
        )
      },
      Revoked: ($, { key }) =>
        $.evolve({
          confirming: null,
          revoking: $.model.revoking.filter((it) => it !== key),
          revoked: [...$.model.revoked, key]
        }),
      Failed: ($, { error }) => $.evolve({ error, revoking: [] }),
      FailedCreate: ($, { error }) => $.evolve({ createError: error, state: TokensState.cases.Idle.make({}) }),
      PressedRetry: ($) => $.run(ReadAgain.make())
    },
    view: (h, model) =>
      Loaded(
        h,
        h.queries.tokens,
        { what: "your tokens", tab: "tokens", onRetry: TokensMessage.PressedRetry(), missing: "Tokens" },
        (list) =>
          h.view.style({ gap: 16 }).children(
            model.createError !== null && Text(h).prop("role", "alert").children(model.createError),
            Tokens(h, {
              key: "tokens",
              now: h.props.now,
              state: model.state,
              name: model.name,
              scope: model.scope,
              copied: model.copied,
              tokens: rowsOf(list, model.revoking, model.revoked),
              confirming: model.confirming,
              error: model.error ?? undefined,
              onName: (name) => TokensMessage.TypedName({ name }),
              onScope: (scope) => TokensMessage.PickedScope({ scope }),
              onCreate: TokensMessage.PressedCreate(),
              onCopy: TokensMessage.PressedCopy(),
              onDismiss: TokensMessage.PressedDismiss(),
              onRevoke: (key) => TokensMessage.PressedRevoke({ key }),
              onConfirm: TokensMessage.PressedConfirm(),
              onCancel: TokensMessage.PressedCancel()
            })
          )
      )
  })
  .pipe(Component.provide(SettingsLive))
