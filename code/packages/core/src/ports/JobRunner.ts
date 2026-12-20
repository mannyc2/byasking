import { Context, type Effect, Schema } from "effect"
import {
  CourseId,
  EventId,
  type InvalidJobState,
  JobId,
  type UnknownCourse,
  type UnknownJob,
  type WriteRefused
} from "@tutor/domain"
import { Instant } from "../views.ts"

/** The same states as an MCP task. */
export const JobStatus = Schema.Literals(["working", "input_required", "completed", "failed", "cancelled"])
export type JobStatus = typeof JobStatus.Type

const Tally = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0))
export const JobProgress = Schema.Struct({ done: Tally, total: Schema.NullOr(Tally) })
export type JobProgress = typeof JobProgress.Type

export const JobView = Schema.Struct({
  jobId: JobId,
  kind: Schema.String,
  status: JobStatus,
  statusMessage: Schema.NullOr(Schema.String),
  progress: Schema.NullOr(JobProgress),
  /** How long the job is kept from when it was created. Null means for good. */
  ttlMs: Schema.NullOr(Schema.Int),
  result: Schema.NullOr(Schema.Json),
  error: Schema.NullOr(Schema.Json),
  createdAt: Instant,
  updatedAt: Instant
})
export type JobView = typeof JobView.Type

/** Names a conversation in the client that held it. */
export const ExternalSessionId = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(200))

/** Work that outlives the call that asked for it. `eventId` makes a start safe to retry. */
export const StartJobRequest = Schema.TaggedUnion({
  /** Reads a stored transcript and records the checks in it. */
  ImportSession: { eventId: EventId, courseId: CourseId, externalSessionId: ExternalSessionId }
})
export type StartJobRequest = typeof StartJobRequest.Type

/** One learner's jobs. */
export class JobRunner extends Context.Service<
  JobRunner,
  {
    readonly start: (request: StartJobRequest) => Effect.Effect<JobView, UnknownCourse | WriteRefused>
    readonly get: (jobId: JobId) => Effect.Effect<JobView, UnknownJob>
    /** Newest first. */
    readonly list: Effect.Effect<ReadonlyArray<JobView>>
    readonly cancel: (jobId: JobId) => Effect.Effect<JobView, UnknownJob | InvalidJobState>
    /** Answers a job that stopped at `input_required`. */
    readonly submitInput: (jobId: JobId, input: Schema.Json) => Effect.Effect<JobView, UnknownJob | InvalidJobState>
  }
>()("@tutor/core/ports/JobRunner") {}
