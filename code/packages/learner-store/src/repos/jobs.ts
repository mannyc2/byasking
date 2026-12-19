import { Context, DateTime, Duration, Effect, Layer, Option, Schema } from "effect"
import { SecureRandom } from "effect/crypto"
import { desc, eq } from "drizzle-orm"
import { InvalidJobState, type JobId, UnknownJob } from "@tutor/domain"
import { type JobProgress, type JobStatus, JobView } from "@tutor/core"
import { type DbError, LearnerDb } from "../db/client.ts"
import { jobs } from "../db/schema.ts"
import { nowMs, utc } from "../db/time.ts"

/** How long a job is kept after it starts when the caller names no TTL. */
export const DEFAULT_JOB_TTL = Duration.days(1)

const TERMINAL: ReadonlySet<JobStatus> = new Set(["completed", "failed", "cancelled"])

export interface JobPatch {
  readonly status?: JobStatus
  readonly statusMessage?: string | null
  readonly progress?: JobProgress | null
  readonly result?: Schema.Json | null
  readonly error?: Schema.Json | null
}

const decodeView = Schema.decodeUnknownSync(JobView)

const toView = (r: typeof jobs.$inferSelect): JobView =>
  decodeView({
    jobId: r.jobId,
    kind: r.kind,
    status: r.status,
    statusMessage: r.statusMessage,
    progress: r.progress ?? null,
    ttlMs: r.ttlMs,
    result: r.result ?? null,
    error: r.error ?? null,
    createdAt: DateTime.formatIso(utc(r.createdAt)),
    updatedAt: DateTime.formatIso(utc(r.updatedAt))
  })

/**
 * Long-running work for the learner (an import, a grading pass), shaped like an MCP task. A job past its TTL is
 * gone: reads treat it as unknown. A finished job can't change.
 */
export class JobRepo extends Context.Service<
  JobRepo,
  {
    readonly start: (input: {
      readonly kind: string
      readonly ttl?: Duration.Duration
      readonly statusMessage?: string
    }) => Effect.Effect<JobView, DbError>
    readonly get: (jobId: JobId) => Effect.Effect<JobView, DbError | UnknownJob>
    /** Live jobs, newest first. */
    readonly list: (limit: number) => Effect.Effect<ReadonlyArray<JobView>, DbError>
    readonly update: (jobId: JobId, patch: JobPatch) => Effect.Effect<JobView, DbError | UnknownJob | InvalidJobState>
    readonly cancel: (jobId: JobId) => Effect.Effect<JobView, DbError | UnknownJob | InvalidJobState>
    /** Hands `input` to a job that stopped at `input_required`, and sets it working again. */
    readonly submitInput: (
      jobId: JobId,
      input: Schema.Json
    ) => Effect.Effect<JobView, DbError | UnknownJob | InvalidJobState>
  }
>()("@tutor/learner-store/repos/jobs/JobRepo") {
  static readonly layer = Layer.effect(
    JobRepo,
    Effect.gen(function* () {
      const { db } = yield* LearnerDb
      const random = yield* SecureRandom.SecureRandom

      const expired = (r: typeof jobs.$inferSelect, now: number) => r.ttlMs !== null && r.createdAt + r.ttlMs <= now

      const start = Effect.fn("JobRepo.start")(function* (input: {
        readonly kind: string
        readonly ttl?: Duration.Duration
        readonly statusMessage?: string
      }) {
        const now = yield* nowMs
        const rows = yield* db
          .insert(jobs)
          .values({
            jobId: `job_${yield* random.uuidV4()}`,
            kind: input.kind,
            status: "working",
            statusMessage: input.statusMessage ?? null,
            ttlMs: Duration.toMillis(input.ttl ?? DEFAULT_JOB_TTL),
            createdAt: now,
            updatedAt: now
          })
          .returning()
        const row = rows[0]
        return row === undefined ? yield* Effect.die("Inserting a job returned no row") : toView(row)
      })

      const find = Effect.fnUntraced(function* (jobId: JobId) {
        const rows = yield* db.select().from(jobs).where(eq(jobs.jobId, jobId)).limit(1)
        const row = rows[0]
        if (row === undefined) return yield* new UnknownJob({ jobId })
        if (expired(row, yield* nowMs)) {
          yield* db.delete(jobs).where(eq(jobs.jobId, jobId))
          return yield* new UnknownJob({ jobId })
        }
        return row
      })

      const get = Effect.fn("JobRepo.get")(function* (jobId: JobId) {
        return toView(yield* find(jobId))
      })

      const list = Effect.fn("JobRepo.list")(function* (limit: number) {
        const now = yield* nowMs
        const rows = yield* db.select().from(jobs).orderBy(desc(jobs.createdAt), desc(jobs.jobId)).limit(limit)
        return rows.filter((r) => !expired(r, now)).map(toView)
      })

      const update = Effect.fn("JobRepo.update")(function* (jobId: JobId, patch: JobPatch) {
        const row = yield* find(jobId)
        if (TERMINAL.has(row.status)) return yield* new InvalidJobState({ jobId, status: row.status })
        const set = {
          ...(patch.status === undefined ? {} : { status: patch.status }),
          ...(patch.statusMessage === undefined ? {} : { statusMessage: patch.statusMessage }),
          ...(patch.progress === undefined ? {} : { progress: patch.progress }),
          ...(patch.result === undefined ? {} : { result: patch.result }),
          ...(patch.error === undefined ? {} : { error: patch.error }),
          updatedAt: yield* nowMs
        }
        const rows = yield* db.update(jobs).set(set).where(eq(jobs.jobId, jobId)).returning()
        return Option.match(Option.fromNullishOr(rows[0]), {
          onNone: () => toView({ ...row, ...set }),
          onSome: toView
        })
      })

      const cancel = Effect.fn("JobRepo.cancel")(function* (jobId: JobId) {
        return yield* update(jobId, { status: "cancelled", statusMessage: "Cancelled" })
      })

      const submitInput = Effect.fn("JobRepo.submitInput")(function* (jobId: JobId, input: Schema.Json) {
        const { status } = yield* find(jobId)
        if (status !== "input_required") return yield* new InvalidJobState({ jobId, status })
        return yield* update(jobId, { status: "working", result: input })
      })

      return JobRepo.of({ start, get, list, update, cancel, submitInput })
    })
  )
}
