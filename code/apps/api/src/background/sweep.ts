import { Cause, Console, Effect, Option } from "effect"
import { AccountDirectory, type LearnerAlarm } from "@tutor/auth"
import type { LearnerId } from "@tutor/domain"
import { FailureCounter, failureLine } from "../errorReporter.ts"
import { Learners } from "../services.ts"
import { runAccountDeletion } from "./deleteAccount.ts"

/** How many alarms, and how many deletions, one sweep takes on. The rest wait for the next one. */
export const SWEEP_BATCH = 100
/** How many learners' objects one sweep works on at once. */
export const SWEEP_CONCURRENCY = 8

export interface SweepOptions {
  readonly batch?: number
  readonly concurrency?: number
}

/** What one sweep did. A failure is reported where it happened and leaves its row due, for the next sweep. */
export interface SweepReport {
  readonly woken: number
  readonly deleted: number
  readonly failed: number
}

/**
 * The hourly sweep. It wakes every learner whose alarm is due by the directory, in case the object's own alarm was
 * lost, and writes back when each next needs waking. Then it deletes every account whose grace has run out. Both work
 * in bounded batches, a few learners at a time, and one learner's failure never stops the others.
 */
export const runSweep = Effect.fn("runSweep")(function* (options: SweepOptions = {}) {
  const { batch = SWEEP_BATCH, concurrency = SWEEP_CONCURRENCY } = options
  const directory = yield* AccountDirectory
  const accounts = yield* Learners
  const counter = yield* FailureCounter
  const log = yield* Console.Console

  /** Says so the two ways every failure is recorded, naming the learner by their pseudonymous id and nothing else. */
  const report =
    (kind: string, message: string, learnerId?: LearnerId) =>
    (cause: Cause.Cause<unknown>): Effect.Effect<"failed"> =>
      Effect.sync(() => {
        log.error(
          failureLine({ kind, message, ...(learnerId === undefined ? {} : { learnerId }), cause: Cause.pretty(cause) })
        )
        counter.writeDataPoint({ indexes: [kind], blobs: [kind], doubles: [1] })
        return "failed" as const
      })

  const listed = <A, E>(kind: string, list: Effect.Effect<ReadonlyArray<A>, E>) =>
    list.pipe(Effect.catchCause((cause) => Effect.as(report(kind, "The sweep couldn't read the directory")(cause), [])))

  const wake = (alarm: LearnerAlarm) =>
    Effect.gen(function* () {
      const next = yield* accounts.object(alarm).wake({})
      yield* Option.match(next, {
        onNone: () => directory.clearAlarm(alarm.learnerId),
        onSome: ({ at, reason }) =>
          directory.upsertAlarm({ learnerId: alarm.learnerId, jurisdiction: alarm.jurisdiction, nextAt: at, reason })
      })
      return "woken" as const
    }).pipe(Effect.catchCause(report("sweep_wake", "A learner's object didn't wake", alarm.learnerId)))

  const alarms = yield* listed("sweep_alarms", directory.listDueAlarms(batch))
  const woken = yield* Effect.forEach(alarms, wake, { concurrency })

  const due = yield* listed("sweep_deletions", directory.listDueDeletions(batch))
  const deletions = yield* Effect.forEach(
    due,
    ({ learnerId }) =>
      runAccountDeletion(learnerId).pipe(
        Effect.catchCause(report("account_deletion", "An account deletion stopped partway", learnerId))
      ),
    { concurrency }
  )

  const count = (outcomes: ReadonlyArray<string>, outcome: string) => outcomes.filter((o) => o === outcome).length
  return {
    woken: count(woken, "woken"),
    deleted: count(deletions, "deleted"),
    failed: count(woken, "failed") + count(deletions, "failed")
  } satisfies SweepReport
})
