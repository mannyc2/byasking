import { OpenTui } from "@effect/ui-opentui"
import { Stack, Text } from "@tutor/design-system/tui"
import type { AccessScope, AgentGrant } from "@tutor/ui/account/logic"
import { accessScopes } from "@tutor/ui/account/logic"
import { ConnectedAgents } from "@tutor/ui/account/tui"
import { agentNames } from "@tutor/ui/logic"
import { Effect, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { GetAgents } from "../../queries.ts"
import { GetSite, GetTokens, RevokeToken } from "../../settings.ts"
import type { TokenInfo } from "../../settingsApi.ts"
import { failedWords, Loaded } from "./common.ts"

const Message = UiSchema.TaggedEnum({
  PressedRevoke: { key: Schema.String },
  PressedConfirm: {},
  PressedCancel: {},
  Revoked: { key: Schema.String },
  Failed: { key: Schema.String, error: Schema.String },
  PressedRetry: {}
})

const ReadAgain = Command.make("ReadAgentsAgain", {}, () =>
  Effect.as(Effect.all([GetTokens.invalidate(), GetAgents.invalidate()]), Component.noop)
)

const isScope = (scope: string): scope is AccessScope => accessScopes.some((each) => each === scope)

/** A token is how an agent here holds its access, so revoking the token shuts that agent out. */
const grantOf =
  (revoking: ReadonlyArray<string>) =>
  ({ agent, lastUsedAt, name, scopes, tokenId }: TokenInfo): AgentGrant => ({
    key: tokenId,
    agent,
    host: name,
    scopes: scopes.filter(isScope),
    lastUsed: lastUsedAt,
    state: revoking.includes(tokenId) ? "Revoking" : "Active"
  })

/** The agents that can reach the learner's courses, and a way to cut one off. */
export const AgentsTab = OpenTui.component({
  name: "AgentsTab",
  props: Schema.Struct({ now: Schema.DateTimeZoned }),
  model: Schema.Struct({
    confirming: Schema.NullOr(Schema.String),
    revoking: Schema.Array(Schema.String),
    error: Schema.NullOr(Schema.String)
  }),
  message: Message,
  queries: {
    tokens: { query: GetTokens, args: () => ({}) },
    agents: { query: GetAgents, args: () => ({}) },
    site: { query: GetSite, args: () => ({}) }
  }
}).make({
  init: () => ({ confirming: null, revoking: [], error: null }),
  update: {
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
              Message.Failed({ key, error: failedWords(error, { what: "Access", tab: "agents", site }) })
          })
        )
      )
    },
    Revoked: ($, { key }) => $.evolve({ revoking: $.model.revoking.filter((it) => it !== key) }),
    Failed: ($, { error, key }) => $.evolve({ revoking: $.model.revoking.filter((it) => it !== key), error }),
    PressedRetry: ($) => $.run(ReadAgain.make())
  },
  view: (h, model) =>
    Loaded(h, h.queries.tokens, { what: "your agents", onRetry: Message.PressedRetry() }, (tokens) => {
      const known = Option.getOrUndefined(AsyncResult.value(h.queries.agents))?.agents ?? []
      const others = known.filter((agent) => !tokens.some((token) => token.agent === agent))
      return Stack(h, { gap: 6 }).children(
        (tokens.length > 0 || others.length === 0) &&
          ConnectedAgents(h, {
            key: "agents",
            now: h.props.now,
            grants: tokens.map(grantOf(model.revoking)),
            confirming: model.confirming,
            error: model.error ?? undefined,
            onRevoke: (key) => Message.PressedRevoke({ key }),
            onConfirm: Message.PressedConfirm(),
            onCancel: Message.PressedCancel()
          }),
        others.length > 0 &&
          Text(h, { tone: "quiet" }).children(
            `${others.map((agent) => agentNames[agent]).join(" and ")} signed in through your browser. ` +
              "Disconnect from inside that app."
          )
      )
    })
})
