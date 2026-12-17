import { Effect } from "effect"
import { implement } from "@tutor/capability"
import { mcpStoreContracts, whoami } from "./contracts.ts"
import { LearnerStore } from "./LearnerStore.ts"
import { CurrentPrincipal } from "./principal.ts"

const whoamiCapability = implement(whoami, () =>
  Effect.gen(function*() {
    const p = yield* CurrentPrincipal
    return { learnerId: p.learnerId, client: p.client, scopes: p.scopes, timeZone: p.timeZone }
  }))

const storeCapabilities = mcpStoreContracts.map((contract) =>
  implement(contract, (input: any) =>
    Effect.gen(function*() {
      const store = yield* LearnerStore
      return yield* store.call(contract, input)
    }) as any)
)

/** Every M0 tool, implemented. Handlers need the caller's principal and their store, both provided per request. */
export const tutorCapabilities = [whoamiCapability, ...storeCapabilities]
