import { DateTime, Duration, Effect, Result } from "effect"
import type { Failure, Input, Output } from "@tutor/capability"
import type { Principal, StoreContract } from "@tutor/core"
import type { LearnerEngine } from "./engine.ts"

const POLL = Duration.millis(500)

/** How long a call may wait, and when its answer is worth returning early. Only two reads wait. */
const waitOf = (contract: StoreContract, input: any): { readonly seconds: number; readonly done: (out: any) => boolean } => {
  switch (contract.name) {
    case "read_answer":
      return { seconds: input.waitSeconds ?? 20, done: (out) => out.status === "answered" }
    case "get_session":
      return input.afterSeq === undefined
        ? { seconds: 0, done: () => true }
        : { seconds: input.waitSeconds ?? 20, done: (out) => out.seq > input.afterSeq }
    default:
      return { seconds: 0, done: () => true }
  }
}

/**
 * Runs one call on the engine. read_answer and a get_session with afterSeq look again every half second until
 * their answer changes or their wait runs out. The object stays free to take the learner's answer meanwhile,
 * because the engine is only busy while it reads.
 */
export const runCall = <C extends StoreContract>(
  engine: LearnerEngine,
  principal: Principal,
  contract: C,
  input: Input<C>
): Effect.Effect<Result.Result<Output<C>, Failure<C>>> =>
  Effect.gen(function*() {
    const wait = waitOf(contract, input)
    const start = yield* DateTime.now
    const deadline = DateTime.toEpochMillis(start) + wait.seconds * 1000
    let now = start
    while (true) {
      const result = engine.handle(principal, contract, input, now)
      if (Result.isFailure(result) || wait.done(result.success)) return result
      if (DateTime.toEpochMillis(now) + Duration.toMillis(POLL) > deadline) return result
      yield* Effect.sleep(POLL)
      now = yield* DateTime.now
    }
  })
