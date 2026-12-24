import { Context, DateTime, Effect, HashMap, Layer, Option, Schema } from "effect"
import { UnknownCourse, WriteRefused } from "@tutor/domain"
import { GradeCorrection } from "@tutor/domain/deciders/correctGrade"
import {
  JobView,
  LearnerStore,
  LearnerStoreLive,
  LearnerTx as CoreLearnerTx,
  LearnerChange,
  type LearnerWrite,
  type LiveChange,
  type Principal,
  StartJobRequest
} from "@tutor/core"
import {
  type CorrectGrade,
  correctionWrite,
  encodeCorrectGrade,
  GradeCorrectedJson
} from "@tutor/core/capabilities/grades"
import {
  Appearance,
  DEFAULT_NUDGE_TIME,
  defaultAppearance,
  patchPreferences,
  type UpdateSettings
} from "@tutor/core/capabilities/settings"
import { dieOnDbError, LearnerDb } from "./db/client.ts"
import { gradeCorrections, learner } from "./db/schema.ts"
import { EventJournal } from "./repos/events.ts"
import { JobRepo } from "./repos/jobs.ts"
import { LearnerSettingsRepo } from "./repos/learnerSettings.ts"
import { Reminders } from "./reminders.ts"
import type { LearnerMethods } from "./rpc.ts"
import { LearnerTx, refusing, type LogRead, type WriteError, type WriteResult } from "./tx.ts"
import type { HandlersOf } from "./wire.ts"

/** Settles a store write for its caller: storage failures die, refusals are wrapped, and pages hear what moved. */
const settle =
  (onChanged: (changes: ReadonlyArray<LiveChange>) => Effect.Effect<void>) =>
  <A, E>(write: Effect.Effect<WriteResult<A>, E | WriteError>): Effect.Effect<A, E | WriteRefused> =>
    write.pipe(
      refusing,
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
          .pipe(settle(onChanged))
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

  const startImportJob = Effect.fn("LearnerObject.startImportJob")(function* (
    principal: Principal,
    request: StartJobRequest
  ) {
    const { output, replayed } = yield* tx
      .write(
        {
          principal,
          key: request.eventId,
          tool: "start_import_job",
          args: yield* Effect.orDie(Schema.encodeEffect(StartJobRequest)(request)),
          output: Schema.toCodecJson(JobView)
        },
        Effect.fnUntraced(function* ({ projection }) {
          const { courseId } = request
          if (!HashMap.has(projection.courses, courseId)) return yield* new UnknownCourse({ courseId })
          const job = yield* jobs.start({ kind: request._tag, statusMessage: "Queued for import." })
          return { change: LearnerChange.Append({ events: [] }), respond: () => job }
        })
      )
      .pipe(refusing)
    // A retry gets the first answer. Nothing changed, so no page hears of it.
    return replayed ? output : yield* afterJob(output)
  })

  return {
    listCourses: ({ principal }) => runStore(principal, (s) => s.listCourses),
    getCourse: ({ input, principal }) => runStore(principal, (s) => s.getCourse(input)),
    getDueReviews: ({ input, principal }) => runStore(principal, (s) => s.getDueReviews(input)),
    getSkillHistory: ({ input, principal }) =>
      runStore(principal, (s) => s.getSkillHistory(input), journal.readBySkill(input.courseId, input.skillId)),
    exportMyData: ({ input, principal }) =>
      runStore(
        principal,
        (s) => s.exportMyData(input),
        // One more than a page holds, which is how the store knows there is a next one.
        journal.readAfter(input.afterSeq ?? 0, (input.limit ?? MAX_EXPORT_PAGE) + 1)
      ),
    createCourse: ({ input, principal }) => runStore(principal, (s) => s.createCourse(input)),
    deleteCourse: ({ input, principal }) => runStore(principal, (s) => s.deleteCourse(input)),
    startSession: ({ input, principal }) => runStore(principal, (s) => s.startSession(input)),
    endSession: ({ input, principal }) => runStore(principal, (s) => s.endSession(input)),
    recordCheck: ({ grade, input, principal }) => runStore(principal, (s) => s.recordCheck(input, grade)),
    voidCheck: ({ input, principal }) => runStore(principal, (s) => s.voidCheck(input)),
    requestLevelChange: ({ input, principal }) => runStore(principal, (s) => s.requestLevelChange(input)),
    startImportJob: ({ principal, request }) => startImportJob(principal, request),
    submitJobInput: ({ input, jobId }) => jobs.submitInput(jobId, input).pipe(Effect.flatMap(afterJob))
  } satisfies Partial<HandlersOf<typeof LearnerMethods>>
})

const encodeCorrection = Schema.encodeSync(GradeCorrection)
const encodeAppearance = Schema.encodeSync(Appearance)
const decodeAppearance = Schema.decodeUnknownOption(Appearance)

/**
 * Serves the account's preferences and grade corrections inside the Learner object. `rearm` sets the object's alarm
 * again once a change to when reminders go out has committed.
 */
export const makeAccountStoreMethods = Effect.fnUntraced(function* (
  onChanged: (changes: ReadonlyArray<LiveChange>) => Effect.Effect<void>,
  rearm: Effect.Effect<void>
) {
  const tx = yield* LearnerTx
  const { db, transaction } = yield* LearnerDb
  const settings = yield* LearnerSettingsRepo
  const reminders = yield* Reminders

  const preferences = Effect.gen(function* () {
    const { nudgesEnabled, timeZone } = yield* settings.getSettings
    const [row] = yield* db
      .select({ name: learner.name, nudgeTime: learner.nudgeTime, appearance: learner.appearance })
      .from(learner)
    const appearance = Option.flatMap(Option.fromNullishOr(row?.appearance), decodeAppearance)
    return {
      name: row?.name ?? null,
      timeZone,
      nudgesEnabled,
      nudgeTime: row?.nudgeTime ?? DEFAULT_NUDGE_TIME,
      appearance: Option.getOrElse(appearance, () => defaultAppearance)
    }
  })

  // Which day a check counts for depends on the time zone, so a new one refolds the learner's progress with it.
  const updatePreferences = (patch: UpdateSettings) =>
    Effect.gen(function* () {
      const current = yield* preferences
      if (patch.timeZone !== undefined && patch.timeZone !== current.timeZone) {
        yield* settings.setTimeZone(patch.timeZone)
        yield* tx.rebuild
      }
      if (patch.nudgesEnabled !== undefined) yield* settings.setNudges(patch.nudgesEnabled)
      const { appearance, name, nudgeTime } = patchPreferences(current, patch)
      yield* db.update(learner).set({ name, nudgeTime, appearance: encodeAppearance(appearance) })
      yield* reminders.reschedule
    }).pipe(transaction, Effect.andThen(rearm), Effect.andThen(preferences))

  const correctGrade = (principal: Principal, input: CorrectGrade) =>
    tx
      .write(
        {
          principal,
          key: input.eventId,
          tool: "correct_grade",
          args: encodeCorrectGrade(input),
          output: GradeCorrectedJson
        },
        (before) =>
          Effect.gen(function* () {
            const { correction, events, reply } = yield* Effect.fromResult(correctionWrite(input, before.snapshot))
            // In the write's own transaction: the reason is kept exactly when the new grade is.
            if (Option.isSome(correction)) {
              const { actor, checkId, correctionId, courseId, from, grader, reason, skillId, to } = encodeCorrection(
                correction.value
              )
              const correctedAt = DateTime.toEpochMillis(before.now)
              yield* db
                .insert(gradeCorrections)
                .values({ correctionId, checkId, courseId, skillId, from, to, grader, reason, actor, correctedAt })
            }
            return { change: LearnerChange.Append({ events }), respond: (after) => reply(after.snapshot) }
          })
      )
      .pipe(settle(onChanged))

  return {
    preferences: () => preferences,
    updatePreferences: updatePreferences,
    correctGrade: ({ input, principal }) => correctGrade(principal, input)
  } satisfies Partial<HandlersOf<typeof LearnerMethods>>
})
