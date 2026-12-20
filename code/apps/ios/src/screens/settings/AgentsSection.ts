/** The agents that can reach the learner's courses, and a way to cut one off. */
import { Native } from "@effect/ui-native"
import { Stack, Text } from "@tutor/design-system/native"
import { type AgentGrant, agentName } from "@tutor/ui/account/logic"
import { ConnectedAgents } from "@tutor/ui/account/native"
import { Effect, Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { GetAgents } from "../../services/queries.ts"
import { RevokeGrant, SettingsLive } from "../../services/settings.ts"
import { GetGrants, type GrantList } from "../../services/settingsApi.ts"
import { failedWords, isNotThereYet, Loaded } from "./common.ts"

const AgentsMessage = UiSchema.TaggedEnum({
  PressedRevoke: { key: Schema.String },
  PressedConfirm: {},
  PressedCancel: {},
  Revoked: { key: Schema.String },
  FailedRevoke: { key: Schema.String, error: Schema.String },
  PressedRetry: {}
})

const ReadAgain = Command.make("ReadAgentsAgain", {}, () =>
  Effect.as(Effect.all([GetGrants.invalidate(), GetAgents.invalidate()]), Component.noop)
)

/** Each grant as the list shows it, with how far its revoking has got. */
const grantsOf = (
  { grants }: GrantList,
  revoking: ReadonlyArray<string>,
  revoked: ReadonlyArray<string>
): ReadonlyArray<AgentGrant> =>
  grants.map(({ agent, grantId, host, lastUsedAt, scopes }) => ({
    key: grantId,
    agent,
    host,
    scopes,
    lastUsed: lastUsedAt,
    state: revoked.includes(grantId) ? "Revoked" : revoking.includes(grantId) ? "Revoking" : "Active"
  }))

/** The agents the server knows reach the courses, before it can say which grant lets each in. */
const KnownAgents = <M>(h: Native.Tags<M>, known: ReadonlyArray<AgentGrant["agent"]>) =>
  Stack(h, { gap: 3 }).children(
    known.length === 0
      ? Text(h, { tone: "quiet" }).children("No agents connected.")
      : Stack(h, { gap: 2 }).children(...known.map((agent) => Text(h, {}).key(agent).children(agentName({ agent })))),
    known.length > 0 &&
      Text(h, { role: "small", tone: "muted" }).children(
        "Access can't be revoked from the phone yet. Revoke it on the web, in Settings, under Connected agents."
      )
  )

export const AgentsSection = Native.component({
  name: "AgentsSection",
  props: Schema.Struct({ now: Schema.DateTimeZoned }),
  model: Schema.Struct({
    confirming: Schema.NullOr(Schema.String),
    revoking: Schema.Array(Schema.String),
    revoked: Schema.Array(Schema.String),
    error: Schema.NullOr(Schema.String)
  }),
  message: AgentsMessage,
  queries: {
    grants: { query: GetGrants, args: () => ({}) },
    agents: { query: GetAgents, args: () => ({}) }
  }
})
  .make({
    init: () => ({ confirming: null, revoking: [], revoked: [], error: null }),
    update: {
      PressedRevoke: ($, { key }) => $.evolve({ confirming: key, error: null }),
      PressedCancel: ($) => $.evolve({ confirming: null }),
      PressedConfirm: ($) => {
        const key = $.model.confirming
        if (key === null) return $.model
        // The dialog stays open, working, until the grant is gone.
        return $.evolve({ revoking: [...$.model.revoking, key] }).run(
          RevokeGrant.make({ grantId: key }).pipe(
            Command.match({
              onSuccess: () => AgentsMessage.Revoked({ key }),
              onFailure: ({ status }) => AgentsMessage.FailedRevoke({ key, error: failedWords(status, "Access") })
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
      FailedRevoke: ($, { error, key }) => $.evolve({ revoking: $.model.revoking.filter((it) => it !== key), error }),
      PressedRetry: ($) => $.run(ReadAgain.make())
    },
    view: (h, model) => {
      const { agents, grants } = h.queries
      const controls = {
        key: "agents",
        now: h.props.now,
        confirming: model.confirming,
        error: model.error ?? undefined,
        onRevoke: (key: string) => AgentsMessage.PressedRevoke({ key }),
        onConfirm: AgentsMessage.PressedConfirm(),
        onCancel: AgentsMessage.PressedCancel()
      }
      const retry = {
        what: "your agents",
        tab: "agents",
        onRetry: AgentsMessage.PressedRetry(),
        missing: "Access"
      } as const
      // Until the server lists grants, the agents it knows of show with no way to revoke them: there is no grant to name.
      if (AsyncResult.isFailure(grants) && isNotThereYet(grants.cause)) {
        return Loaded(h, agents, retry, ({ agents: known }) => KnownAgents(h, known))
      }
      return Loaded(h, grants, retry, (list) =>
        ConnectedAgents(h, { ...controls, grants: grantsOf(list, model.revoking, model.revoked) })
      )
    }
  })
  .pipe(Component.provide(Layer.mergeAll(SettingsLive, GetAgents.layer)))
