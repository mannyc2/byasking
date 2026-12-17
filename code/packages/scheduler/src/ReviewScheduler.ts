import { Config, Context, Effect, Layer } from "effect"
import type { ScheduleNext } from "@tutor/domain"
import { ladderNext } from "./ladder.ts"

/**
 * Which review schedule the projection uses. `next` is a pure function (settled 2026-12-16, question 9),
 * so the Learner object can call it inside transactionSync. FSRS-6 joins in M4 as a second Layer.
 */
export class ReviewScheduler extends Context.Service<ReviewScheduler, {
  readonly kind: "ladder"
  readonly next: ScheduleNext
}>()("tutor/scheduler/ReviewScheduler") {
  static readonly ladder = Layer.succeed(ReviewScheduler, ReviewScheduler.of({ kind: "ladder", next: ladderNext }))

  static readonly layer = Layer.unwrap(Effect.gen(function*() {
    yield* Config.Literals(["ladder"], "SCHEDULER").pipe(Config.withDefault("ladder" as const))
    return ReviewScheduler.ladder
  }))
}
