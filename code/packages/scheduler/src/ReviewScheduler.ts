import { Config, Context, Effect, Layer } from "effect"
import type { ScheduleNext } from "@tutor/domain"
import { fsrs6Schedule } from "./fsrs6.ts"
import { ladderNext } from "./ladder.ts"

/** The schedules there are. `SCHEDULER` picks one; the ladder stays the default and the fallback. */
export const SCHEDULER_KINDS = ["ladder", "fsrs6"] as const
export type SchedulerKind = (typeof SCHEDULER_KINDS)[number]

/**
 * Which review schedule the projection uses. `next` is a pure function, so the Learner object can call it inside
 * transactionSync.
 */
export class ReviewScheduler extends Context.Service<
  ReviewScheduler,
  {
    readonly kind: SchedulerKind
    readonly next: ScheduleNext
  }
>()("@tutor/scheduler/ReviewScheduler") {
  static readonly ladder = Layer.succeed(ReviewScheduler, ReviewScheduler.of({ kind: "ladder", next: ladderNext }))

  /** FSRS-6 through ts-fsrs 5.4.2, pinned, without fuzz. A ladder card moves over at its next rating. */
  static readonly fsrs6 = Layer.succeed(ReviewScheduler, ReviewScheduler.of({ kind: "fsrs6", next: fsrs6Schedule }))

  static readonly layer = Layer.unwrap(
    Effect.gen(function* () {
      const kind = yield* Config.Literals(SCHEDULER_KINDS, "SCHEDULER").pipe(
        Config.withDefault<SchedulerKind>("ladder")
      )
      return kind === "fsrs6" ? ReviewScheduler.fsrs6 : ReviewScheduler.ladder
    })
  )
}
