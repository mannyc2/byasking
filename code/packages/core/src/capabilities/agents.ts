import { Context, Effect, Layer, Schema } from "effect"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import { defineContract, NoInput } from "@tutor/capability"
import { Agent } from "@tutor/domain"
import { Declared, UnknownGrant } from "../declared.ts"
import { Scope } from "../principal.ts"
import { Instant } from "../views.ts"

/** The agents that can reach the learner's courses, the latest let in first, and the address to give another. */
export const AgentList = Schema.Struct({ agents: Schema.Array(Agent), address: Schema.String })
export type AgentList = typeof AgentList.Type

/** An agent let in through the consent page, with what it may do. */
export const GrantInfo = Schema.Struct({
  grantId: Schema.String,
  agent: Agent,
  /** Where its access goes: the host the consent page named. */
  host: Schema.String,
  scopes: Schema.Array(Scope),
  lastUsedAt: Schema.NullOr(Instant)
})
export type GrantInfo = typeof GrantInfo.Type

export const GrantList = Schema.Struct({ grants: Schema.Array(GrantInfo) })
export type GrantList = typeof GrantList.Type

/** The agents the caller has let in, by the consent page or with a personal token. */
export class ConnectedAgents extends Context.Service<
  ConnectedAgents,
  {
    readonly agents: Effect.Effect<AgentList>
    /** Those let in by the consent page. Personal tokens are listed with the tokens. */
    readonly grants: Effect.Effect<ReadonlyArray<GrantInfo>>
    /** Whether there was a grant to revoke. */
    readonly revoke: (grantId: string) => Effect.Effect<boolean>
  }
>()("@tutor/core/capabilities/agents/ConnectedAgents") {}

export const listAgents = defineContract("list_agents", {
  description: "The agents that can reach the learner's courses, and the address to give another.",
  scope: "tutor:read",
  input: NoInput,
  output: AgentList,
  errors: [],
  annotations: { title: "List agents", readOnly: true, idempotent: true },
  dependencies: [ConnectedAgents],
  http: { method: "GET", path: "/api/agents" }
})

export const listGrants = defineContract("list_grants", {
  description: "Every agent let in through the consent page, with what it may do and when it last did.",
  scope: "tutor:manage",
  input: NoInput,
  output: GrantList,
  errors: [],
  annotations: { title: "List connected agents", readOnly: true, idempotent: true },
  dependencies: [ConnectedAgents],
  http: { method: "GET", path: "/api/grants" }
})

export const revokeGrant = defineContract("revoke_grant", {
  description: "Let an agent out at once: its tokens are refused from the next call.",
  scope: "tutor:manage",
  input: Schema.Struct({ grantId: Schema.String }),
  output: HttpApiSchema.NoContent,
  errors: [Declared.UnknownGrant],
  annotations: { title: "Disconnect an agent", readOnly: false, destructive: true, idempotent: true },
  dependencies: [ConnectedAgents],
  http: { method: "DELETE", path: "/api/grants/:grantId" }
})

export const Agents = Layer.mergeAll(
  listAgents.layer(() => ConnectedAgents.use((connected) => connected.agents)),
  listGrants.layer(() =>
    Effect.map(
      ConnectedAgents.use((connected) => connected.grants),
      (grants) => ({ grants })
    )
  ),
  revokeGrant.layer(({ grantId }) =>
    Effect.flatMap(
      ConnectedAgents.use((connected) => connected.revoke(grantId)),
      (revoked) => (revoked ? Effect.void : Effect.fail(new UnknownGrant({ grantId })))
    )
  )
)
