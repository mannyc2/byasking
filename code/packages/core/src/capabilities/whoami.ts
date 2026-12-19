import { Effect, Schema } from "effect"
import { defineContract, NoInput } from "@tutor/capability"
import { Agent } from "@tutor/domain"
import { LearnerStore } from "../ports/LearnerStore.ts"
import { CurrentPrincipal, Scope } from "../principal.ts"

export const whoami = defineContract("whoami", {
  description: "Who you are signed in as: the learner, this client, its scopes and the learner's time zone.",
  scope: "tutor:read",
  input: NoInput,
  output: Schema.Struct({
    learnerId: Schema.String,
    client: Schema.String,
    agent: Agent,
    scopes: Schema.Array(Scope),
    timeZone: Schema.String
  }),
  errors: [],
  annotations: { title: "Who am I", readOnly: true, idempotent: true },
  dependencies: [CurrentPrincipal, LearnerStore],
  http: { method: "GET", path: "/api/whoami" },
  mcp: { exposed: true }
})

export const WhoAmI = whoami.layer(() =>
  Effect.gen(function* () {
    const { agent, client, learnerId, scopes } = yield* CurrentPrincipal
    const store = yield* LearnerStore
    const { timeZone } = yield* store.settings
    return { learnerId, client, agent, scopes, timeZone }
  })
)
