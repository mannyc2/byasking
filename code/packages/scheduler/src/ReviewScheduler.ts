import { Config, Context, Effect, Layer } from "effect"
import type { ScheduleNext } from "@tutor/domain"
import { ladderNext } from "./ladder.ts"

/**
 * Which review schedule the projection uses. `next` is a pure function,
 * so the Learner object can call it inside transactionSync. Another schedule joins as a second Layer.
 */
export class ReviewScheduler extends Context.Service<
  ReviewScheduler,
  {
    readonly kind: "ladder"
    readonly next: ScheduleNext
  }
>()("@tutor/scheduler/ReviewScheduler") {
  static readonly ladder = Layer.succeed(ReviewScheduler, ReviewScheduler.of({ kind: "ladder", next: ladderNext }))

  static readonly layer = Layer.unwrap(
    Effect.gen(function* () {
      yield* Config.Literals(["ladder"], "SCHEDULER").pipe(Config.withDefault("ladder" as const))
      return ReviewScheduler.ladder
    })
  )
}
