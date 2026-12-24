import { AccountDirectory, type LearnerAlarm } from "@tutor/auth"
import { Effect, Option } from "effect"
import { recordFailure } from "../errorReporter.ts"
import { Learners } from "../services.ts"

/** How many learners one sweep takes on, and how many of their objects it works on at once. The rest wait. */
export const SWEEP = { batch: 100, concurrency: 8 }

export const countOf = <A>(outcomes: ReadonlyArray<A>, outcome: A) => outcomes.filter((one) => one === outcome).length

/** Wakes one learner's object, and writes back when it next needs waking. */
const wake = Effect.fn("wakeLearner")(function* (alarm: LearnerAlarm) {
  const directory = yield* AccountDirectory
  const { jurisdiction, learnerId } = alarm
  const next = yield* (yield* Learners).object(alarm).wake({})
  yield* Option.match(next, {
    onNone: () => directory.clearAlarm(learnerId),
    onSome: ({ at, reason }) => directory.upsertAlarm({ learnerId, jurisdiction, nextAt: at, reason })
  })
})

/**
 * Wakes every learner whose alarm is due by the directory, in case the object's own alarm was lost. One learner's
 * failure never stops the others: it's reported, and leaves their row due for the next sweep.
 */
export const wakeDue = Effect.fn("wakeDue")(function* ({ batch, concurrency }: typeof SWEEP = SWEEP) {
  const directory = yield* AccountDirectory
  const alarms = yield* directory
    .listDueAlarms(batch)
    .pipe(
      Effect.catchCause((cause) =>
        Effect.as(recordFailure("sweep_alarms", "The sweep couldn't read the directory")(cause), [])
      )
    )
  const outcomes = yield* Effect.forEach(
    alarms,
    (alarm) =>
      wake(alarm).pipe(
        Effect.as("woken" as const),
        Effect.catchCause((cause) =>
          Effect.as(
            recordFailure("sweep_wake", "A learner's object didn't wake", { learnerId: alarm.learnerId })(cause),
            "failed" as const
          )
        )
      ),
    { concurrency }
  )
  return { woken: countOf(outcomes, "woken"), failed: countOf(outcomes, "failed") }
})
