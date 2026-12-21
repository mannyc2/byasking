import { OpenTui } from "@effect/ui-opentui"
import { Stack, Text } from "@tutor/design-system/tui"
import type { AccessScope, AgentGrant } from "@tutor/ui/account/logic"
import { accessScopes } from "@tutor/ui/account/logic"
import { ConnectedAgents } from "@tutor/ui/account/tui"
import { agentNames } from "@tutor/ui/logic"
import { Effect, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { GetGrants, RevokeGrant } from "../../account.ts"
import type { GrantInfo } from "../../accountApi.ts"
import type { ApiFailed } from "../../http.ts"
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
  Effect.as(Effect.all([GetTokens.invalidate(), GetGrants.invalidate(), GetAgents.invalidate()]), Component.noop)
)

const isScope = (scope: string): scope is AccessScope => accessScopes.some((each) => each === scope)

/** Grants and tokens share one list, so each key says which it is, and so which route revokes it. */
const GRANT = "grant:"
const TOKEN = "token:"

const stateOf = (key: string, revoking: ReadonlyArray<string>): AgentGrant["state"] =>
  revoking.includes(key) ? "Revoking" : "Active"

/** An agent let in through a browser holds a grant. Revoking it ends every sign-in that agent has. */
const fromGrant =
  (revoking: ReadonlyArray<string>) =>
  ({ agent, grantId, host, lastUsedAt, scopes }: GrantInfo): AgentGrant => ({
    key: `${GRANT}${grantId}`,
    agent,
    host,
    scopes: scopes.filter(isScope),
    lastUsed: lastUsedAt,
    state: stateOf(`${GRANT}${grantId}`, revoking)
  })

/** A token is how an agent here holds its access, so revoking the token shuts that agent out. */
const fromToken =
  (revoking: ReadonlyArray<string>) =>
  ({ agent, lastUsedAt, name, scopes, tokenId }: TokenInfo): AgentGrant => ({
    key: `${TOKEN}${tokenId}`,
    agent,
    host: name,
    scopes: scopes.filter(isScope),
    lastUsed: lastUsedAt,
    state: stateOf(`${TOKEN}${tokenId}`, revoking)
  })

const revoked = (key: string, site: AsyncResult.AsyncResult<string, unknown>) =>
  Command.match({
    onSuccess: () => Message.Revoked({ key }),
    onFailure: (error: ApiFailed) =>
      Message.Failed({ key, error: failedWords(error, { what: "Access", tab: "agents", site }) })
  })

const revoking = (key: string, site: AsyncResult.AsyncResult<string, unknown>) =>
  key.startsWith(GRANT)
    ? RevokeGrant.make({ grantId: key.slice(GRANT.length) }).pipe(revoked(key, site))
    : RevokeToken.make({ tokenId: key.slice(TOKEN.length) }).pipe(revoked(key, site))

/**
 * The agents that can reach the learner's courses, and a way to cut one off. The dialog stays open while it works, and
 * says so there if it couldn't. A server that doesn't list grants yet leaves only tokens to revoke here.
 */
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
    grants: { query: GetGrants, args: () => ({}) },
    agents: { query: GetAgents, args: () => ({}) },
    site: { query: GetSite, args: () => ({}) }
  }
}).make({
  init: () => ({ confirming: null, revoking: [], error: null }),
  update: {
    PressedRevoke: ($, { key }) => $.evolve({ confirming: key, error: null }),
    PressedCancel: ($) => $.evolve({ confirming: null, error: null }),
    PressedConfirm: ($) => {
      const key = $.model.confirming
      const { site } = $.queries
      if (key === null || $.model.revoking.includes(key)) return $.model
      return $.evolve({ revoking: [...$.model.revoking, key], error: null }).run(revoking(key, site))
    },
    Revoked: ($, { key }) =>
      $.evolve({
        confirming: $.model.confirming === key ? null : $.model.confirming,
        revoking: $.model.revoking.filter((it) => it !== key)
      }),
    Failed: ($, { error, key }) => $.evolve({ revoking: $.model.revoking.filter((it) => it !== key), error }),
    PressedRetry: ($) => $.run(ReadAgain.make())
  },
  view: (h, model) =>
    Loaded(h, h.queries.tokens, { what: "your agents", onRetry: Message.PressedRetry() }, (tokens) => {
      const grants = Option.getOrNull(AsyncResult.value(h.queries.grants)) ?? []
      const known = Option.getOrUndefined(AsyncResult.value(h.queries.agents))?.agents ?? []
      const held = new Set([...tokens, ...grants].map(({ agent }) => agent))
      const others = known.filter((agent) => !held.has(agent))
      const all = [...grants.map(fromGrant(model.revoking)), ...tokens.map(fromToken(model.revoking))]
      return Stack(h, { gap: 6 }).children(
        (all.length > 0 || others.length === 0) &&
          ConnectedAgents(h, {
            key: "agents",
            now: h.props.now,
            grants: all,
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
