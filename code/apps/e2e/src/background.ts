import { Clock, Effect, Layer, Ref } from "effect"
import type { LearnerId } from "@tutor/domain"
import {
  corpusIngestWorkflow,
  type CorpusIngestParams,
  type IngestReport
} from "@tutor/api/workflows/corpusIngestWorkflow"
import { type DeletionReport, deleteAccountWorkflow } from "@tutor/api/workflows/deleteAccountWorkflow"
import { onCron, SWEEP_CRON } from "@tutor/api/workflows/scheduled"
import { memorySteps, StepJournal, type StepRecord, type WorkflowSteps } from "@tutor/api/workflows/steps"

/** One instance of the deletion workflow, run to its end: what it reported, and each step as the journal kept it. */
export interface DeletionRun {
  readonly report: DeletionReport
  readonly steps: ReadonlyArray<StepRecord>
}

/**
 * One firing of the hourly Cron Trigger at the stack's now, as the Worker's `scheduled` handler runs it. Each deletion
 * whose grace is over is handed to its own instance of the deletion workflow, which runs here to its end with a journal
 * of its own, as Cloudflare would run it; then the sweep wakes every learner whose alarm is due.
 */
export const hourlySweep = Effect.gen(function* () {
  const runs: Array<DeletionRun> = []
  const services =
    yield* Effect.context<
      Exclude<Effect.Services<ReturnType<typeof deleteAccountWorkflow>>, WorkflowSteps | StepJournal>
    >()
  const instance = (learnerId: LearnerId) =>
    Effect.gen(function* () {
      const report = yield* deleteAccountWorkflow({ learnerId })
      runs.push({ report, steps: yield* Ref.get(yield* StepJournal) })
    }).pipe(
      // @effect-diagnostics-next-line strictEffectProvide:off -- each instance keeps its own step state, as on Cloudflare
      Effect.provide(Layer.fresh(memorySteps)),
      Effect.provideContext(services),
      Effect.orDie
    )
  yield* onCron({ cron: SWEEP_CRON, scheduledTime: yield* Clock.currentTimeMillis }, instance)
  return runs
})

/** Each ingest an upload started, run to its end with a journal of its own, in the order they were started. */
export const runIngests = (
  started: ReadonlyArray<{ readonly instanceId: string; readonly params: CorpusIngestParams }>
): Effect.Effect<
  ReadonlyArray<IngestReport & { readonly instanceId: string }>,
  never,
  Exclude<Effect.Services<ReturnType<typeof corpusIngestWorkflow>>, WorkflowSteps | StepJournal>
> =>
  Effect.forEach(
    started,
    ({ instanceId, params }) =>
      corpusIngestWorkflow(params).pipe(
        Effect.map((report) => ({ ...report, instanceId })),
        // @effect-diagnostics-next-line strictEffectProvide:off -- each instance keeps its own step state, as on Cloudflare
        Effect.provide(Layer.fresh(memorySteps)),
        Effect.orDie
      ),
    { concurrency: 1 }
  )
