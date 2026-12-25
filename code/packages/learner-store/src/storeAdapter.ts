import type { PortOf } from "@tutor/capability"
import { DateTime, Effect, HashMap, Option, Schema } from "effect"
import { UnknownCourse } from "@tutor/domain"
import { GradeCorrection } from "@tutor/domain/deciders/correctGrade"
import { decideEditSkillMap } from "@tutor/domain/deciders/skillMapEdit"
import {
  type CallerCalls,
  JobView,
  LearnerChange,
  learnerStoreOver,
  type LiveChange,
  type OwnCalls,
  type Principal,
  StartJobRequest
} from "@tutor/core"
import { CorrectGrade, correctionWrite, GradeCorrected } from "@tutor/core/capabilities/grades"
import {
  Appearance,
  DEFAULT_NUDGE_TIME,
  defaultAppearance,
  patchPreferences,
  type UpdateSettings
} from "@tutor/core/capabilities/settings"
import { EditSkillMap, SkillMapView } from "@tutor/core/capabilities/skillMap"
import { type DbError, dieOnDbError, LearnerDb } from "./db/client.ts"
import { gradeCorrections, learner } from "./db/schema.ts"
import { Reminders } from "./reminders.ts"
import { BeatsRepo, stageOver } from "./repos/beats.ts"
import { DiagramsRepo } from "./repos/diagrams.ts"
import { EventJournal } from "./repos/events.ts"
import { JobRepo } from "./repos/jobs.ts"
import { LearnerSettingsRepo } from "./repos/learnerSettings.ts"
import { LearnerTx, type LogRead, type WriteResult } from "./tx.ts"

/** A write's answer, once the live pages have heard which courses it changed. */
const announcing =
  (onChanged: (changes: ReadonlyArray<LiveChange>) => Effect.Effect<void>) =>
  <A, E>(write: Effect.Effect<WriteResult<A>, E>): Effect.Effect<A, E> =>
    write.pipe(
      Effect.tap(({ changed, seq }) =>
        changed.length === 0
          ? Effect.void
          : onChanged(changed.map((courseId) => ({ _tag: "ProjectionChanged", courseId, seq })))
      ),
      Effect.map(({ output }) => output)
    )

const encodeCorrection = Schema.encodeSync(GradeCorrection)
const encodeAppearance = Schema.encodeSync(Appearance)
const decodeAppearance = Schema.decodeUnknownOption(Appearance)

/** The longest page `export_my_data` gives. */
const MAX_EXPORT_PAGE = 500
const DEFAULT_LIST_LIMIT = 50

/**
 * Everything of the learner's own, as each caller has it, inside the Learner object: every port over its one atomic
 * `LearnerTx`. `onChanged` tells the live pages and sets the alarm again; `arm` only sets the alarm, for a write that
 * tells the pages itself.
 */
export const makeOwnPorts = Effect.fnUntraced(function* (
  onChanged: (changes: ReadonlyArray<LiveChange>) => Effect.Effect<void>,
  afterJob: (job: JobView) => Effect.Effect<JobView>,
  arm: Effect.Effect<void>
) {
  const tx = yield* LearnerTx
  const journal = yield* EventJournal
  const jobs = yield* JobRepo
  const diagrams = yield* DiagramsRepo
  const stage = stageOver(yield* BeatsRepo, onChanged)
  const { db, transaction } = yield* LearnerDb
  const settings = yield* LearnerSettingsRepo
  const reminders = yield* Reminders

  /**
   * The caller's `LearnerStore`, over the object's atomic `LearnerTx`. `log` fetches the events its read needs: history
   * and export are the only ones that look at any.
   */
  const storeFor = (principal: Principal, log?: LogRead) =>
    learnerStoreOver({
      read: dieOnDbError(tx.read(principal, log)),
      write: ({ decide, ...request }) =>
        announcing(onChanged)(tx.write({ ...request, principal }, (before) => Effect.fromResult(decide(before))))
    })

  const startImportJob = Effect.fn("LearnerObject.startImportJob")(function* (
    principal: Principal,
    request: StartJobRequest
  ) {
    const { output, replayed } = yield* tx.write(
      { principal, operation: "start_import_job", input: StartJobRequest, output: JobView, value: request },
      Effect.fnUntraced(function* ({ projection }) {
        const { courseId } = request
        if (!HashMap.has(projection.courses, courseId)) return yield* new UnknownCourse({ courseId })
        const job = yield* jobs.start({ kind: request._tag, statusMessage: "Queued for import." })
        return { change: LearnerChange.Append({ events: [] }), reply: () => job }
      })
    )
    // A retry gets the first answer. Nothing changed, so no page hears of it.
    return replayed ? output : yield* afterJob(output)
  })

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
    }).pipe(transaction, Effect.andThen(arm), Effect.andThen(preferences))

  const correctGrade = (principal: Principal, input: CorrectGrade) =>
    tx
      .write(
        { principal, operation: "correct_grade", input: CorrectGrade, output: GradeCorrected, value: input },
        Effect.fnUntraced(function* (before) {
          const { correction, events, reply } = yield* Effect.fromResult(correctionWrite(input, before))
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
          return { change: LearnerChange.Append({ events }), reply }
        })
      )
      .pipe(announcing(onChanged))

  const editSkillMap = (principal: Principal, value: EditSkillMap) =>
    tx
      .write(
        { principal, operation: "edit_skill_map", input: EditSkillMap, output: SkillMapView, value },
        ({ projection }) =>
          Effect.map(Effect.fromResult(decideEditSkillMap(projection, value)), ({ events, skills, version }) => ({
            change: LearnerChange.Append({ events }),
            reply: () => ({ courseId: value.courseId, version, skills })
          }))
      )
      .pipe(announcing(onChanged))

  const forCaller = (principal: Principal): PortOf<typeof CallerCalls, DbError> => ({
    ...storeFor(principal),
    getSkillHistory: (input) =>
      storeFor(principal, journal.readBySkill(input.courseId, input.skillId)).getSkillHistory(input),
    exportMyData: (input) => {
      // One more than a page holds, which is how the store knows there is a next one.
      const page = journal.readAfter(input.afterSeq ?? 0, (input.limit ?? MAX_EXPORT_PAGE) + 1)
      return storeFor(principal, page).exportMyData(input)
    },
    ...diagrams.writesFor(principal, arm),
    startJob: (request) => startImportJob(principal, request),
    correctGrade: (input) => correctGrade(principal, input),
    editSkillMap: (input) => editSkillMap(principal, input)
  })

  const forAnyone: PortOf<typeof OwnCalls, DbError> = {
    ...stage,
    ...diagrams.reads,
    getJob: ({ jobId }) => jobs.get(jobId),
    listJobs: jobs.list(DEFAULT_LIST_LIMIT),
    cancelJob: ({ jobId }) => Effect.flatMap(jobs.cancel(jobId), afterJob),
    submitJobInput: ({ input, jobId }) => Effect.flatMap(jobs.submitInput(jobId, input), afterJob),
    preferences,
    updatePreferences
  }
  return { forCaller, forAnyone }
})
