import { Effect, Layer, Schema } from "effect"
import { defineContract, modelText } from "@tutor/capability"
import { CourseId, EventId, JobId } from "@tutor/domain"
import { Declared, writeRefusals } from "../declared.ts"
import { ExternalSessionId, JobRunner, JobView, StartJobRequest } from "../ports/JobRunner.ts"
import { LearnerStore } from "../ports/LearnerStore.ts"
import { TranscriptStore } from "../ports/TranscriptStore.ts"
import { sentTurnFields, storedTurns } from "./transcripts.ts"

const JobRef = Schema.Struct({ jobId: JobId })

/** Enough for an agent to follow a job: its state, and what to call next. */
const jobText = ({ jobId, status, statusMessage }: JobView) =>
  modelText(
    `Job ${jobId} is ${status}.${statusMessage === null ? "" : ` ${statusMessage}`}` +
      (status === "working" ? " Call get_job later; there is no need to wait for it." : "")
  )

export const getJob = defineContract("get_job", {
  description: "Where a background job stands, such as an import. Jobs run on their own, so carry on and look later.",
  scope: "tutor:read",
  input: JobRef,
  output: JobView,
  errors: [Declared.UnknownJob],
  annotations: { title: "Get a job", readOnly: true, idempotent: true },
  dependencies: [JobRunner],
  http: { method: "GET", path: "/api/jobs/:jobId" },
  mcp: { exposed: true }
})

export const cancelJob = defineContract("cancel_job", {
  description: "Stop a background job that hasn't finished. What it already recorded stays.",
  scope: "tutor:write",
  input: JobRef,
  output: JobView,
  errors: [Declared.UnknownJob, Declared.InvalidJobState],
  annotations: { title: "Cancel a job", readOnly: false, destructive: false, idempotent: true },
  dependencies: [JobRunner],
  http: { method: "POST", path: "/api/jobs/cancel" },
  mcp: { exposed: true, toModelOutput: jobText }
})

export const importSession = defineContract("import_session", {
  description:
    "Record the checks from a past conversation whose transcript this server already has, such as one a " +
    "hook sent. externalSessionId is that conversation's id in its own client. Returns a job at once.",
  scope: "tutor:write",
  input: Schema.Struct({ eventId: EventId, courseId: CourseId, externalSessionId: ExternalSessionId }),
  output: JobView,
  errors: [Declared.UnknownCourse, ...writeRefusals],
  annotations: { title: "Import a session", readOnly: false, destructive: false, idempotent: true },
  dependencies: [JobRunner],
  mcp: { exposed: true, toModelOutput: jobText }
})

/** A whole transcript in one request: stored, then read by the same job as import_session. The course is looked up
 * first, so turns for a course the learner hasn't got are never stored. */
export const submitImport = defineContract("submit_import", {
  description: "Send a past conversation's transcript and start recording the checks in it.",
  scope: "tutor:write",
  input: Schema.Struct({ ...sentTurnFields, eventId: EventId, courseId: CourseId }),
  output: JobView,
  errors: [Declared.UnknownCourse, ...writeRefusals],
  annotations: { title: "Submit an import", readOnly: false, destructive: false, idempotent: true },
  dependencies: [JobRunner, LearnerStore, TranscriptStore],
  http: { method: "POST", path: "/api/imports" }
})

const startImport = (request: Omit<Extract<StartJobRequest, { readonly _tag: "ImportSession" }>, "_tag">) =>
  JobRunner.use((jobs) => jobs.startJob(StartJobRequest.cases.ImportSession.make(request)))

/** Following and stopping jobs, on every surface. */
export const FollowJobs = Layer.mergeAll(
  getJob.layer((input) => JobRunner.use((jobs) => jobs.getJob(input))),
  cancelJob.layer((input) => JobRunner.use((jobs) => jobs.cancelJob(input)))
)

/**
 * Both imports, which no surface offers: they start a job, and nothing processes one yet. When something does, put
 * `importSession` in `toolContracts`, `submitImport` in `apiContracts.jobs` and this in `Shared` (see index.ts).
 */
export const Imports = Layer.mergeAll(
  importSession.layer((input) => startImport(input).pipe(Effect.unwrapReason("WriteRefused"))),
  submitImport.layer((input) =>
    Effect.gen(function* () {
      const { courseId, eventId, externalSessionId } = input
      const transcripts = yield* TranscriptStore
      yield* LearnerStore.use((store) => store.getCourse({ courseId }))
      yield* transcripts.appendTurns(storedTurns(input))
      return yield* startImport({ eventId, courseId, externalSessionId })
    }).pipe(Effect.unwrapReason("WriteRefused"))
  )
)
