import * as Cloudflare from "@alchemy.run/cloudflare"
import { type Context, Effect } from "effect"
import type { Digest } from "effect/crypto"
import type { AccountDirectory } from "@tutor/auth"
import type { CorpusSearch } from "@tutor/core/ports/CorpusSearch"
import type { CourseStore } from "@tutor/core/ports/CourseStore"
import type { AccountAccess, LearnerAccounts } from "../background/deleteAccount.ts"
import type { FailureCounter } from "../errorReporter.ts"
import { onCloudflareSteps } from "./cloudflareSteps.ts"
import {
  type CorpusIngestParams,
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

/** What the cron and the workflows run on: the directory, the learners' objects, the catalogue and the uploads. */
export type BackgroundServices =
  | AccountDirectory
  | AccountAccess
  | LearnerAccounts
  | SignInRecords
  | FailureCounter
  | SourceUploads
  | CourseStore
  | CorpusSearch
  | Digest.Digest

/** A workflow's name in the Worker's bindings, and in Cloudflare's dashboard. */
export const DELETE_ACCOUNT_WORKFLOW = "DeleteAccount"
export const CORPUS_INGEST_WORKFLOW = "CorpusIngest"

/**
 * The Worker's background work: the deletion and ingest workflows, each step of theirs durable, and the hourly cron
 * that sweeps alarms and starts deletions. `services` is the Worker's, built once per isolate; a deploy has none, and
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

  yield* Cloudflare.Workers.cron(SWEEP_CRON, ({ cron, scheduledTime }) =>
    running(
      onCron({ cron, scheduledTime }, (learnerId) =>
        Effect.asVoid(deletion.create({ id: deletionInstanceId(learnerId, scheduledTime), params: { learnerId } }))
      )
    )
  )
  return { deletion, ingest }
})
