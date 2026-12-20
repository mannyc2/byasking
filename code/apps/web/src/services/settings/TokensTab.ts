import type { TokenRow } from "@tutor/ui/account/logic"
import { Tokens } from "@tutor/ui/account/web"
import { Effect, Redacted, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { GetTokens, TokenScope, type TokenList } from "../SettingsApi.ts"
import { failedWords, Loaded } from "./common.ts"
import { CreateToken, RevokeToken, SettingsLive } from "./commands.ts"

const TokensMessage = UiSchema.TaggedEnum({
  TypedName: { name: Schema.String },
  PickedScope: { scope: TokenScope },
  PressedCreate: {},
  Created: { secret: Schema.Redacted(Schema.String) },
  PressedCopy: {},
  Copied: {},
  PressedDismiss: {},
  PressedRevoke: { key: Schema.String },
  PressedConfirm: {},
  PressedCancel: {},
  Revoked: { key: Schema.String },
  Failed: { error: Schema.String },
  PressedRetry: {}
})

const TokensState = Schema.TaggedUnion({
  Idle: {},
  Creating: {},
  ShownOnce: { secret: Schema.Redacted(Schema.String) },
  Dismissed: {}
})

/** The secret goes to the clipboard and nowhere else. A browser that refuses leaves it on screen to select. */
const Copy = Command.make("CopyToken", { args: { secret: Schema.Redacted(Schema.String) } }, ({ secret }) =>
  Effect.tryPromise(() => globalThis.navigator.clipboard.writeText(Redacted.value(secret))).pipe(
    Effect.as(TokensMessage.Copied()),
    Effect.orElseSucceed(() => Component.noop)
  )
)

const ReadAgain = Command.make("ReadTokensAgain", {}, () => Effect.as(GetTokens.invalidate(), Component.noop))

const rowsOf = ({ tokens }: TokenList, revoking: ReadonlyArray<string>): ReadonlyArray<TokenRow> =>
  tokens.map(({ createdAt, lastFour, lastUsedAt, name, scope, tokenId }) => ({
    key: tokenId,
    name,
    lastFour,
    scope,
    created: createdAt,
    lastUsed: lastUsedAt,
    state: revoking.includes(tokenId) ? "Revoking" : "Active"
  }))

/** Personal tokens for scripts and agents without a sign-in. A new one's secret shows once. */
export const TokensTab = Html.component({
  name: "TokensTab",
  props: Schema.Struct({ now: Schema.DateTimeZoned }),
  model: Schema.Struct({
    state: TokensState,
    name: Schema.String,
    scope: TokenScope,
    copied: Schema.Boolean,
    confirming: Schema.NullOr(Schema.String),
    revoking: Schema.Array(Schema.String),
    error: Schema.NullOr(Schema.String)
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
      error: null
    }),
    update: {
      TypedName: ($, { name }) => $.evolve({ name }),
      PickedScope: ($, { scope }) => $.evolve({ scope }),
      PressedCreate: ($) => {
        const name = $.model.name.trim()
        if (name === "" || $.model.state._tag === "Creating") return $.model
        return $.evolve({ state: TokensState.cases.Creating.make({}), error: null }).run(
          CreateToken.make({ name, scope: $.model.scope }).pipe(
            Command.match({
              onSuccess: ({ secret }) => TokensMessage.Created({ secret: Redacted.make(secret) }),
              onFailure: ({ status }) => TokensMessage.Failed({ error: failedWords(status, "Tokens") })
            })
          )
        )
      },
      Created: ($, { secret }) =>
        $.evolve({ state: TokensState.cases.ShownOnce.make({ secret }), name: "", copied: false }),
      PressedCopy: ($) =>
        $.model.state._tag === "ShownOnce" ? $.run(Copy.make({ secret: $.model.state.secret })) : $.model,
      Copied: ($) => $.evolve({ copied: true }),
      PressedDismiss: ($) => $.evolve({ state: TokensState.cases.Dismissed.make({}), copied: false }),
      PressedRevoke: ($, { key }) => $.evolve({ confirming: key, error: null }),
      PressedCancel: ($) => $.evolve({ confirming: null }),
      PressedConfirm: ($) => {
        const key = $.model.confirming
        if (key === null) return $.model
        return $.evolve({ confirming: null, revoking: [...$.model.revoking, key] }).run(
          RevokeToken.make({ tokenId: key }).pipe(
            Command.match({
              onSuccess: () => TokensMessage.Revoked({ key }),
              onFailure: ({ status }) => TokensMessage.Failed({ error: failedWords(status, "Tokens") })
            })
          )
        )
      },
      Revoked: ($, { key }) => $.evolve({ revoking: $.model.revoking.filter((it) => it !== key) }),
      Failed: ($, { error }) =>
        $.evolve({
          error,
          revoking: [],
          state: $.model.state._tag === "Creating" ? TokensState.cases.Idle.make({}) : $.model.state
        }),
      PressedRetry: ($) => $.run(ReadAgain.make())
    },
    view: (h, model) =>
      Loaded(
        h,
        h.queries.tokens,
        { what: "your tokens", tab: "tokens", onRetry: TokensMessage.PressedRetry(), missing: "Tokens" },
        (list) =>
          Tokens(h, {
            key: "tokens",
            now: h.props.now,
            state: model.state,
            name: model.name,
            scope: model.scope,
            copied: model.copied,
            tokens: rowsOf(list, model.revoking),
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
  })
  .pipe(Component.provide(SettingsLive))
