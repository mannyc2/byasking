import { Console, DateTime, Effect } from "effect"
import { AccountDirectory } from "@tutor/auth"
import type { LearnerId } from "@tutor/domain"
import { countOf, SWEEP, wakeDue } from "../background/sweep.ts"
import { recordFailure } from "../errorReporter.ts"
import { deleteAccountWorkflow } from "./deleteAccountWorkflow.ts"
import { inlineSteps, WorkflowSteps } from "./steps.ts"

/** The sweep's schedule: hourly, on the hour. */
export const SWEEP_CRON = "0 * * * *"

/** One firing of a Cron Trigger, as the scheduled handler is given it. */
export interface CronFire {
  readonly cron: string
  readonly scheduledTime: number
}

/** Hands an account whose grace is over to its deletion workflow. */
type StartDeletion = (learnerId: LearnerId) => Effect.Effect<void>

/** What one hourly sweep did, as its log line says it. */
export interface ScheduledReport {
  readonly woken: number
  /** Deletions handed to the deletion workflow. */
  readonly deletionsStarted: number
  /** Deletions run here instead, because the workflow couldn't be started. */
  readonly deletedInline: number
  readonly failed: number
}

/** Runs the deletion here, since its workflow couldn't be started. Left halfway, it's still due at the next sweep. */
const deleteHere = (learnerId: LearnerId) =>
  deleteAccountWorkflow({ learnerId }).pipe(
    Effect.provideService(WorkflowSteps, inlineSteps),
    Effect.map(({ outcome }) => (outcome === "deleted" ? ("inline" as const) : ("skipped" as const))),
    Effect.catchCause((cause) =>
      Effect.as(
        recordFailure("account_deletion", "An account deletion stopped partway", { learnerId })(cause),
        "failed" as const
      )
    )
  )

const handOver = (learnerId: LearnerId, startDeletion: StartDeletion) =>
  startDeletion(learnerId).pipe(
    Effect.as("started" as const),
    Effect.catchCause((cause) =>
      Effect.andThen(
        recordFailure("deletion_workflow", "The deletion workflow didn't start; deleting here", { learnerId })(cause),
        deleteHere(learnerId)
      )
    )
  )

/**
 * The Worker's `scheduled` handler. Every account whose grace is over gets an instance of the deletion workflow, which
 * takes it through its five steps durably; if the workflow can't be started the deletion runs here, so an outage there
 * never holds a deletion up. Then the sweep wakes every learner whose alarm the directory says is due. Every failure is
 * reported where it happens (a JSON line and a data point, naming no one but by pseudonymous id), and the run ends with
 * one line that says what it did. Cloudflare never sees a failed run: Alchemy's cron source swallows them, so nothing
 * here is left to fail unreported.
 */
export const scheduledSweep = Effect.fn("scheduledSweep")(function* (fire: CronFire, startDeletion: StartDeletion) {
  const directory = yield* AccountDirectory
  const due = yield* directory
    .listDueDeletions(SWEEP.batch)
    .pipe(
      Effect.catchCause((cause) =>
        Effect.as(recordFailure("cron_deletions", "The sweep couldn't read the directory")(cause), [])
      )
    )
  const handed = yield* Effect.forEach(due, ({ learnerId }) => handOver(learnerId, startDeletion), {
    concurrency: SWEEP.concurrency
  })
  const swept = yield* wakeDue()
  const result: ScheduledReport = {
    woken: swept.woken,
    deletionsStarted: countOf(handed, "started"),
    deletedInline: countOf(handed, "inline"),
    failed: swept.failed + countOf(handed, "failed")
  }
  yield* Console.info(sweepLine(fire, result))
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
export const onCron = (fire: CronFire, startDeletion: StartDeletion) =>
  scheduledSweep(fire, startDeletion).pipe(
    Effect.asVoid,
    Effect.catchCause(recordFailure("cron_sweep", "The hourly sweep failed"))
  )
