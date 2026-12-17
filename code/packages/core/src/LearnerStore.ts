import { Context, type Effect } from "effect"
import type { Failure, Input, Output } from "@tutor/capability"
import type { StoreContract } from "./contracts.ts"

/**
 * The learner's store: in production one Durable Object per learner, reached by a stub; in tests an in-process
 * engine on SQLite. Every tool but whoami is one call here. The store is already bound to the caller's learner.
 */
export class LearnerStore extends Context.Service<LearnerStore, {
  readonly call: <C extends StoreContract>(contract: C, input: Input<C>) => Effect.Effect<Output<C>, Failure<C>>
}>()("tutor/core/LearnerStore") {}
