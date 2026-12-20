import { Cause, Console, DateTime, Effect } from "effect"
import { AccountDirectory } from "@tutor/auth"
import type { LearnerId } from "@tutor/domain"
import { runAccountDeletion } from "../background/deleteAccount.ts"
import { runSweep, SWEEP_BATCH, SWEEP_CONCURRENCY } from "../background/sweep.ts"
import { FailureCounter, failureLine } from "../errorReporter.ts"

/** The sweep's schedule: hourly, on the hour. */
export const SWEEP_CRON = "0 * * * *"

/** One firing of a Cron Trigger, as the scheduled handler is given it. */
export interface CronFire {
  readonly cron: string
  readonly scheduledTime: number
}

/** What one hourly sweep did, as its log line says it. */
export interface ScheduledReport {
  readonly woken: number
  /** Deletions handed to the deletion workflow. */
  readonly deletionsStarted: number
  /** Deletions run here instead, because the workflow couldn't be started. */
  readonly deletedInline: number
  readonly failed: number
}

/**
 * The Worker's `scheduled` handler. Every account whose grace is over gets an instance of the deletion workflow, which
 * takes it through its five steps durably; if the workflow can't be started the deletion runs here, so an outage there
 * never holds a deletion up. Then the sweep wakes every learner whose alarm the directory says is due. Every failure is
 * reported where it happens (a JSON line and a data point, naming no one but by pseudonymous id), and the run ends with
 * one line that says what it did. Cloudflare never sees a failed run: Alchemy's cron source swallows them, so nothing
 * here is left to fail unreported.
 */
export const scheduledSweep = Effect.fn("scheduledSweep")(function* (
  fire: CronFire,
  startDeletion: (learnerId: LearnerId) => Effect.Effect<void>
) {
  const directory = yield* AccountDirectory
  const counter = yield* FailureCounter
  const log = yield* Console.Console

  const report = (kind: string, message: string, learnerId?: LearnerId) => (cause: Cause.Cause<unknown>) =>
    Effect.sync(() => {
      log.error(
        failureLine({ kind, message, ...(learnerId === undefined ? {} : { learnerId }), cause: Cause.pretty(cause) })
      )
      counter.writeDataPoint({ indexes: [kind], blobs: [kind], doubles: [1] })
      return "failed" as const
    })

  const due = yield* directory
    .listDueDeletions(SWEEP_BATCH)
    .pipe(
      Effect.catchCause((cause) =>
        Effect.as(report("cron_deletions", "The sweep couldn't read the directory")(cause), [])
      )
    )

  const handOver = (learnerId: LearnerId) =>
    startDeletion(learnerId).pipe(
      Effect.as("started" as const),
      Effect.catchCause((cause) =>
        Effect.andThen(
          report("deletion_workflow", "The deletion workflow didn't start; deleting here", learnerId)(cause),
          runAccountDeletion(learnerId).pipe(
            Effect.map((outcome) => (outcome === "deleted" ? ("inline" as const) : ("skipped" as const))),
            Effect.catchCause(report("account_deletion", "An account deletion stopped partway", learnerId))
          )
        )
      )
    )
  const handed = yield* Effect.forEach(due, ({ learnerId }) => handOver(learnerId), {
    concurrency: SWEEP_CONCURRENCY
  })

  // The deletions are the workflow's now: the sweep is left only the alarms.
  const alarmsOnly = AccountDirectory.of({ ...directory, listDueDeletions: () => Effect.succeed([]) })
  const swept = yield* runSweep().pipe(Effect.provideService(AccountDirectory, alarmsOnly))

  const count = (outcome: string) => handed.filter((o) => o === outcome).length
  const result: ScheduledReport = {
    woken: swept.woken,
    deletionsStarted: count("started"),
    deletedInline: count("inline"),
    failed: swept.failed + count("failed")
  }
  log.info(sweepLine(fire, result))
  return result
})

/** The sweep's one log line: what fired, when it was due, and what it did. Counts only, never a learner. */
export const sweepLine = (fire: CronFire, result: ScheduledReport): string =>
  JSON.stringify({
    level: result.failed > 0 ? "warn" : "info",
    event: "cron_sweep",
    cron: fire.cron,
    scheduledAt: DateTime.formatIso(DateTime.makeUnsafe(fire.scheduledTime)),
    ...result
  })

/** The handler as the Worker registers it: whatever escapes the sweep is still reported, never lost. */
export const onCron = (fire: CronFire, startDeletion: (learnerId: LearnerId) => Effect.Effect<void>) =>
  scheduledSweep(fire, startDeletion).pipe(
    Effect.asVoid,
    Effect.catchCause((cause) =>
      Effect.gen(function* () {
        const log = yield* Console.Console
        const counter = yield* FailureCounter
        log.error(failureLine({ kind: "cron_sweep", message: "The hourly sweep failed", cause: Cause.pretty(cause) }))
        counter.writeDataPoint({ indexes: ["cron_sweep"], blobs: ["cron_sweep"], doubles: [1] })
      })
    )
  )
