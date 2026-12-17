// Review scheduler as a swappable service. Uses Effect's Clock (via DateTime.now)
// so TestClock drives it in tests; no Date.now() anywhere.
import { Config, Context, DateTime, Effect, Layer } from "effect"
import type { Mastery, Outcome } from "./domain.ts"

export interface NextReview {
  readonly dueAt: DateTime.Utc
  readonly stability: number
  readonly difficulty: number
}

export class ReviewScheduler extends Context.Service<ReviewScheduler, {
  next(m: Mastery, outcome: Outcome): Effect.Effect<NextReview>
}>()("tutor/ReviewScheduler") {
  // Ladder from the design doc: 1/3/7/14/30/60 days.
  static readonly ladder = Layer.succeed(ReviewScheduler, ReviewScheduler.of({
    next: Effect.fn("ReviewScheduler.ladder")(function*(m, outcome) {
      const steps = [1, 3, 7, 14, 30, 60]
      const reps = outcome === "incorrect" ? 0 : m.reps + 1
      const days = steps[Math.min(reps, steps.length - 1)]!
      const now = yield* DateTime.now
      return { dueAt: DateTime.add(now, { days }), stability: days, difficulty: m.difficulty }
    })
  }))

  // FSRS via ts-fsrs would wrap the library in the same interface (sketch only).
  static readonly fsrs = Layer.succeed(ReviewScheduler, ReviewScheduler.of({
    next: Effect.fn("ReviewScheduler.fsrs")(function*(m, _outcome) {
      const now = yield* DateTime.now
      return { dueAt: DateTime.add(now, { days: Math.max(1, Math.round(m.stability)) }), stability: m.stability, difficulty: m.difficulty }
    })
  }))

  // Pick the implementation from config at startup: SCHEDULER=ladder|fsrs.
  static readonly layer = Layer.unwrap(Effect.gen(function*() {
    const kind = yield* Config.Literals(["ladder", "fsrs"], "SCHEDULER").pipe(Config.withDefault("ladder" as const))
    return kind === "fsrs" ? ReviewScheduler.fsrs : ReviewScheduler.ladder
  }))
}
