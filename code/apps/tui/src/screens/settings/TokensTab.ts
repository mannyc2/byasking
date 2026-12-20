import { OpenTui, OpenTuiCommand } from "@effect/ui-opentui"
import type { TokenRow } from "@tutor/ui/account/logic"
import { Tokens } from "@tutor/ui/account/tui"
import { Effect, Redacted, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { CreateToken, GetSite, GetTokens, RevokeToken } from "../../settings.ts"
import type { TokenInfo } from "../../settingsApi.ts"
import { failedWords, Loaded } from "./common.ts"

const TokenScope = Schema.Literals(["read", "write"])

const Message = UiSchema.TaggedEnum({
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

const State = Schema.TaggedUnion({
  Idle: {},
  Creating: {},
  ShownOnce: { secret: Schema.Redacted(Schema.String) },
  Dismissed: {}
})

const ReadAgain = Command.make("ReadTokensAgain", {}, () => Effect.as(GetTokens.invalidate(), Component.noop))

const rowsOf = (tokens: ReadonlyArray<TokenInfo>, revoking: ReadonlyArray<string>): ReadonlyArray<TokenRow> =>
  tokens.map(({ createdAt, lastFour, lastUsedAt, name, scopes, tokenId }) => ({
    key: tokenId,
    name,
    lastFour,
    scope: scopes.includes("tutor:write") ? "write" : "read",
    created: createdAt,
    lastUsed: lastUsedAt,
    state: revoking.includes(tokenId) ? "Revoking" : "Active"
  }))

/** Personal tokens for scripts and agents without a sign-in. A new one's secret shows once. */
export const TokensTab = OpenTui.component({
  name: "TokensTab",
  props: Schema.Struct({ now: Schema.DateTimeZoned }),
  model: Schema.Struct({
    state: State,
    name: Schema.String,
    scope: TokenScope,
    copied: Schema.Boolean,
    confirming: Schema.NullOr(Schema.String),
    revoking: Schema.Array(Schema.String),
    error: Schema.NullOr(Schema.String)
  }),
  message: Message,
  queries: {
    tokens: { query: GetTokens, args: () => ({}) },
    site: { query: GetSite, args: () => ({}) }
  }
}).make({
  init: () => ({
    state: State.cases.Idle.make({}),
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
      const { scope, state } = $.model
      const name = $.model.name.trim()
      const { site } = $.queries
      if (name === "" || state._tag === "Creating") return $.model
      return $.evolve({ state: State.cases.Creating.make({}), error: null }).run(
        CreateToken.make({ name, records: scope === "write" }).pipe(
          Command.match({
            onSuccess: (secret) => Message.Created({ secret }),
            onFailure: (error) =>
              Message.Failed({ error: failedWords(error, { what: "The token", tab: "tokens", site }) })
          })
        )
      )
    },
    Created: ($, { secret }) => $.evolve({ state: State.cases.ShownOnce.make({ secret }), name: "", copied: false }),
    PressedCopy: ($) =>
      $.model.state._tag === "ShownOnce"
        ? $.run(
            OpenTuiCommand.WriteClipboardText.make({ text: Redacted.value($.model.state.secret) }).pipe(
              Command.map(({ status }) =>
                status === "written" || status === "sent" ? Message.Copied() : Component.noop
              )
            )
          )
        : $.model,
    Copied: ($) => $.evolve({ copied: true }),
    PressedDismiss: ($) => $.evolve({ state: State.cases.Dismissed.make({}), copied: false }),
    PressedRevoke: ($, { key }) => $.evolve({ confirming: key, error: null }),
    PressedCancel: ($) => $.evolve({ confirming: null }),
    PressedConfirm: ($) => {
      const key = $.model.confirming
      const { site } = $.queries
      if (key === null) return $.model
      return $.evolve({ confirming: null, revoking: [...$.model.revoking, key] }).run(
        RevokeToken.make({ tokenId: key }).pipe(
          Command.match({
            onSuccess: () => Message.Revoked({ key }),
            onFailure: (error) =>
              Message.Failed({ error: failedWords(error, { what: "The token", tab: "tokens", site }) })
          })
        )
      )
    },
    Revoked: ($, { key }) => $.evolve({ revoking: $.model.revoking.filter((it) => it !== key) }),
    Failed: ($, { error }) =>
      $.evolve({
        error,
        revoking: [],
        state: $.model.state._tag === "Creating" ? State.cases.Idle.make({}) : $.model.state
      }),
    PressedRetry: ($) => $.run(ReadAgain.make())
  },
  view: (h, model) =>
    Loaded(h, h.queries.tokens, { what: "your tokens", onRetry: Message.PressedRetry() }, (tokens) =>
      Tokens(h, {
        key: "tokens",
        now: h.props.now,
        state: model.state,
        name: model.name,
        scope: model.scope,
        copied: model.copied,
        tokens: rowsOf(tokens, model.revoking),
        confirming: model.confirming,
        error: model.error ?? undefined,
        onName: (name) => Message.TypedName({ name }),
        onScope: (scope) => Message.PickedScope({ scope }),
        onCreate: Message.PressedCreate(),
        onCopy: Message.PressedCopy(),
        onDismiss: Message.PressedDismiss(),
        onRevoke: (key) => Message.PressedRevoke({ key }),
        onConfirm: Message.PressedConfirm(),
        onCancel: Message.PressedCancel()
      })
    )
})
