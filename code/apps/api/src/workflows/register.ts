import * as Cloudflare from "@alchemy.run/cloudflare"
import { type Context, Effect } from "effect"
import type { Digest } from "effect/crypto"
import type { AccountDirectory } from "@tutor/auth"
import type { BillingRepo } from "@tutor/billing"
import type { CorpusSearch } from "@tutor/core/ports/CorpusSearch"
import type { CourseStore } from "@tutor/core/ports/CourseStore"
import type { AccountAccess } from "../background/deleteAccount.ts"
import type { Learners } from "../services.ts"
import type { FailureCounter } from "../errorReporter.ts"
import { onCloudflareSteps } from "./cloudflareSteps.ts"
import {
  type CorpusIngestParams,
  CorpusIngestStarter,
  corpusIngestWorkflow,
  type IngestReport,
  type SourceUploads
} from "./corpusIngestWorkflow.ts"
import {
  type DeleteAccountParams,
  deleteAccountWorkflow,
  type DeletionReport,
  deletionInstanceId,
  type SignInRecords
} from "./deleteAccountWorkflow.ts"
import { onCron, SWEEP_CRON } from "./scheduled.ts"
import { type LibraryReport, starterLibraryWorkflow, startLibrary } from "./starterLibraryWorkflow.ts"

/** What the cron and the workflows run on: the directory, the learners' objects, billing, the catalogue and the uploads. */
export type BackgroundServices =
  | AccountDirectory
  | AccountAccess
  | Learners
  | SignInRecords
  | BillingRepo
  | FailureCounter
  | SourceUploads
  | CourseStore
  | CorpusSearch
  | Digest.Digest

/** A workflow's name in the Worker's bindings, and in Cloudflare's dashboard. */
export const DELETE_ACCOUNT_WORKFLOW = "DeleteAccount"
export const CORPUS_INGEST_WORKFLOW = "CorpusIngest"
export const STARTER_LIBRARY_WORKFLOW = "StarterLibrary"

/**
 * The Worker's background work: the deletion, ingest and starter library workflows, each step of theirs durable, and the
 * hourly cron that sweeps alarms, starts deletions and has the library published. `services` is the Worker's, built once per isolate; a deploy has none, and
 * only registers.
 */
export const registerBackground = Effect.fnUntraced(function* (
  services: Context.Context<BackgroundServices> | undefined
) {
  const running = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    services === undefined
      ? Effect.die(new Error("Only the running Worker runs background work"))
      : effect.pipe(Effect.withErrorReporting, Effect.provide(services))

  // A step that runs out of retries fails its instance, which Cloudflare shows as errored, with the cause reported.
  const deletion = yield* Cloudflare.Workflow(
    DELETE_ACCOUNT_WORKFLOW,
    Effect.succeed<Cloudflare.WorkflowImpl<DeleteAccountParams, DeletionReport>>((input) =>
      running(onCloudflareSteps(deleteAccountWorkflow(input))).pipe(Effect.orDie)
    )
  )
  const ingest = yield* Cloudflare.Workflow(
    CORPUS_INGEST_WORKFLOW,
    Effect.succeed<Cloudflare.WorkflowImpl<CorpusIngestParams, IngestReport>>((input) =>
      running(onCloudflareSteps(corpusIngestWorkflow(input))).pipe(Effect.orDie)
    )
  )

  const library = yield* Cloudflare.Workflow(
    STARTER_LIBRARY_WORKFLOW,
    Effect.succeed<Cloudflare.WorkflowImpl<{}, LibraryReport>>(() =>
      running(onCloudflareSteps(starterLibraryWorkflow())).pipe(Effect.orDie)
    )
  )

  yield* Cloudflare.Workers.cron(SWEEP_CRON, ({ cron, scheduledTime }) =>
    running(
      Effect.all(
        [
          onCron({ cron, scheduledTime }, (learnerId) =>
            Effect.asVoid(deletion.create({ id: deletionInstanceId(learnerId, scheduledTime), params: { learnerId } }))
          ),
          startLibrary(scheduledTime, (id) => Effect.asVoid(library.create({ id, params: {} })))
        ],
        { concurrency: 2, discard: true }
      )
    )
  )
  /** Starts an ingest for the upload route, and answers with its instance as soon as Cloudflare has it. */
  const starter = CorpusIngestStarter.of({
    start: ({ instanceId, params }) =>
      Effect.map(ingest.create({ id: instanceId, params }), ({ id }) => ({ instanceId: id }))
  })
  return { deletion, ingest, library, starter }
})
