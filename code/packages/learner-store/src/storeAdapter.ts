import { Context, Effect, HashMap, Layer, Option, Schema } from "effect"
import { IdempotencyConflict, QuotaExceeded, RateLimited, UnknownCourse, WriteRefused } from "@tutor/domain"
import {
  JobView,
  LearnerStore,
  LearnerStoreLive,
  LearnerTx as CoreLearnerTx,
  type LearnerWrite,
  type LiveChange,
  type Principal,
  StartJobRequest
} from "@tutor/core"
import { dieOnDbError, LearnerDb } from "./db/client.ts"
import { LearnerLimits } from "./limits.ts"
import { EventJournal } from "./repos/events.ts"
import { IdempotencyRepo } from "./repos/idempotency.ts"
import { JobRepo } from "./repos/jobs.ts"
import { RateGate } from "./repos/rateGate.ts"
import { StoreMethods, type StoreMethodName } from "./storeRpc.ts"
import { LearnerTx, type LogRead } from "./tx.ts"
import { serve, type WireResult } from "./wire.ts"

const wrapRefusal = <E>(error: E | IdempotencyConflict | RateLimited | QuotaExceeded): E | WriteRefused =>
  error instanceof IdempotencyConflict || error instanceof RateLimited || error instanceof QuotaExceeded
    ? new WriteRefused({ reason: error })
    : error

/** The longest page `export_my_data` gives. */
const MAX_EXPORT_PAGE = 500

/**
 * Serves `@tutor/core`'s `LearnerStore` and `JobRunner` methods inside the Learner object, sharing the object's
 * atomic `LearnerTx` boundary and live notifications.
 */
export const makeStoreMethods = Effect.fnUntraced(function* (
  onChanged: (changes: ReadonlyArray<LiveChange>) => Effect.Effect<void>,
  afterJob: (job: JobView) => Effect.Effect<JobView>
) {
  const tx = yield* LearnerTx
  const db = yield* LearnerDb
  const idempotency = yield* IdempotencyRepo
  const gate = yield* RateGate
  const journal = yield* EventJournal
  const jobs = yield* JobRepo

  /**
   * Builds a `@tutor/core` `LearnerStore` bound to `principal`, using the object's atomic `LearnerTx`. `log` fetches the
   * events its read needs: history and export are the only ones that look at any.
   */
  const storeFor = (principal: Principal, log?: LogRead): Effect.Effect<LearnerStore["Service"]> => {
    const coreTx = CoreLearnerTx.of({
      read: dieOnDbError(tx.read(principal, log)),
      write: <A, E>(write: LearnerWrite<A, E>): Effect.Effect<A, E | WriteRefused> =>
        tx
          .write(
            { principal, key: write.eventId, tool: write.operation, args: write.input, output: write.output },
            (before) =>
              Effect.map(Effect.fromResult(write.decide(before.snapshot)), (decision) => ({
                change: decision.change,
                respond: (after) => decision.reply(after.snapshot)
              }))
          )
          .pipe(
            dieOnDbError,
            Effect.mapError((error) => wrapRefusal<E>(error)),
            Effect.tap((result) => {
              if (result.replayed) return Effect.void
              const courses = [
                ...new Set([...result.appended.map((r) => r.event.courseId), ...Option.toArray(result.forgotCourse)])
              ]
              return courses.length === 0
                ? Effect.void
                : onChanged(courses.map((courseId) => ({ _tag: "ProjectionChanged", courseId, seq: result.seq })))
            }),
            Effect.map((result) => result.output)
          )
    })
    return Effect.scoped(
      Effect.map(Layer.build(Layer.provide(LearnerStoreLive, Layer.succeed(CoreLearnerTx, coreTx))), (ctx) =>
        Context.get(ctx, LearnerStore)
      )
    )
  }

  const runStore = <A, E>(
    principal: Principal,
    f: (store: LearnerStore["Service"]) => Effect.Effect<A, E>,
    log?: LogRead
  ) => Effect.flatMap(storeFor(principal, log), f)

  const encodeJob = Schema.encodeEffect(StartJobRequest)
  const decodeJobView = Schema.decodeUnknownEffect(Schema.toCodecJson(JobView))
  const encodeJobView = Schema.encodeEffect(Schema.toCodecJson(JobView))

  const startImportJob = Effect.fn("LearnerObject.startImportJob")(function* (
    principal: Principal,
    request: StartJobRequest
  ) {
    const args = yield* Effect.orDie(encodeJob(request))
    const started = yield* db
      .transaction(
        Effect.gen(function* () {
          const argsHash = yield* idempotency.argsHash("start_import_job", args)
          const seen = yield* idempotency.lookup({ key: request.eventId, tool: "start_import_job", argsHash })
          if (Option.isSome(seen)) return { job: yield* Effect.orDie(decodeJobView(seen.value)), replayed: true }
          if (yield* journal.hasEvent(request.eventId)) return yield* new IdempotencyConflict({ key: request.eventId })
          const limits = yield* LearnerLimits
          yield* gate.take(`token:${principal.tokenId}`, limits.writesPerToken)
          yield* gate.take("learner", limits.writesPerLearner)
          const snapshot = yield* tx.read(principal)
          if (!HashMap.has(snapshot.projection.courses, request.courseId)) {
            return yield* new UnknownCourse({ courseId: request.courseId })
          }
          const created = yield* jobs.start({ kind: request._tag, statusMessage: "Queued for import." })
          yield* idempotency.save({
            key: request.eventId,
            tool: "start_import_job",
            argsHash,
            result: yield* Effect.orDie(encodeJobView(created))
          })
          return { job: created, replayed: false }
        })
      )
      .pipe(dieOnDbError, Effect.mapError(wrapRefusal))
    // A retry gets the first answer. Nothing changed, so no page hears of it.
    return started.replayed ? started.job : yield* afterJob(started.job)
  })

  const M = StoreMethods
  const handlers: { readonly [K in StoreMethodName]: (wire: unknown) => Effect.Effect<WireResult> } = {
    listCourses: serve(M.listCourses, ({ principal }) => runStore(principal, (s) => s.listCourses)),
    getCourse: serve(M.getCourse, ({ input, principal }) => runStore(principal, (s) => s.getCourse(input))),
    getDueReviews: serve(M.getDueReviews, ({ input, principal }) => runStore(principal, (s) => s.getDueReviews(input))),
    getSkillHistory: serve(M.getSkillHistory, ({ input, principal }) =>
      runStore(principal, (s) => s.getSkillHistory(input), journal.readBySkill(input.courseId, input.skillId))
    ),
    exportMyData: serve(M.exportMyData, ({ input, principal }) =>
      runStore(
        principal,
        (s) => s.exportMyData(input),
        // One more than a page holds, which is how the store knows there is a next one.
        journal.readAfter(input.afterSeq ?? 0, (input.limit ?? MAX_EXPORT_PAGE) + 1)
      )
    ),
    createCourse: serve(M.createCourse, ({ input, principal }) => runStore(principal, (s) => s.createCourse(input))),
    deleteCourse: serve(M.deleteCourse, ({ input, principal }) => runStore(principal, (s) => s.deleteCourse(input))),
    startSession: serve(M.startSession, ({ input, principal }) => runStore(principal, (s) => s.startSession(input))),
    endSession: serve(M.endSession, ({ input, principal }) => runStore(principal, (s) => s.endSession(input))),
    recordCheck: serve(M.recordCheck, ({ grade, input, principal }) =>
      runStore(principal, (s) => s.recordCheck(input, grade))
    ),
    voidCheck: serve(M.voidCheck, ({ input, principal }) => runStore(principal, (s) => s.voidCheck(input))),
    requestLevelChange: serve(M.requestLevelChange, ({ input, principal }) =>
      runStore(principal, (s) => s.requestLevelChange(input))
    ),
    startImportJob: serve(M.startImportJob, ({ principal, request }) => startImportJob(principal, request)),
    submitJobInput: serve(M.submitJobInput, ({ input, jobId }) =>
      dieOnDbError(jobs.submitInput(jobId, input)).pipe(Effect.flatMap(afterJob))
    )
  }
  return handlers
})
