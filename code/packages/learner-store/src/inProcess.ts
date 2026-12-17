import { Effect } from "effect"
import { LearnerStore, type Principal } from "@tutor/core"
import type { LearnerEngine } from "./engine.ts"
import { runCall } from "./waiting.ts"

/** The store as an in-process engine: for tests, the CLI and local runs without a Durable Object. */
export const inProcessStore = (engine: LearnerEngine, principal: Principal): LearnerStore["Service"] =>
  LearnerStore.of({
    call: (contract, input) => Effect.flatMap(runCall(engine, principal, contract, input), Effect.fromResult)
  })
