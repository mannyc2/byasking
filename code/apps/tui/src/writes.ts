/** What the learner changes in their courses, and which reads each change makes out of date. */
import { DateTime, Effect, Layer, Schema } from "effect"
import { Command } from "effect/ui"
import { CourseId, EventId, Level, Outcome, SkillId } from "@tutor/domain"
import { RaiseOutcome, TutorTuiApi } from "./api.ts"
import { ApiFailed } from "./http.ts"
import { GetCourse, GetDueReviews, GetHistory, GetSkillHistory, ListCourses } from "./queries.ts"

const api = <A>(f: (api: TutorTuiApi["Service"]) => A) => Effect.map(TutorTuiApi, f)

/** What a skill's level feeds: the course, its skill, the lists on Today, and History. */
const touched = (courseId: CourseId, skillId: SkillId) => [
  GetCourse.entry({ courseId }),
  GetSkillHistory.entry({ courseId, skillId }),
  ListCourses,
  GetDueReviews,
  GetHistory
]

export class StartOwnCourse extends Command.Service<StartOwnCourse>()("tutor/tui/StartOwnCourse", {
  args: { goal: Schema.String },
  success: Schema.Struct({ courseId: CourseId }),
  error: ApiFailed,
  mode: "queue",
  invalidates: () => [ListCourses, GetDueReviews]
}) {
  static readonly layer = this.toLayer(
    api(
      ({ startOwn }) =>
        ({ goal }) =>
          startOwn(goal)
    )
  )
}

/** Starts a shared course: the learner gets its skill map as it is now. */
export class CopyCourse extends Command.Service<CopyCourse>()("tutor/tui/CopyCourse", {
  args: { courseId: CourseId },
  success: Schema.Struct({ courseId: CourseId }),
  error: ApiFailed,
  mode: "queue",
  invalidates: () => [ListCourses, GetDueReviews]
}) {
  static readonly layer = this.toLayer(
    api(
      ({ copyCourse }) =>
        ({ courseId }) =>
          copyCourse(courseId)
    )
  )
}

/** "I know this, raise it", one level at a time. */
export class RaiseLevel extends Command.Service<RaiseLevel>()("tutor/tui/RaiseLevel", {
  args: { courseId: CourseId, skillId: SkillId, expectedLevel: Level },
  success: RaiseOutcome,
  error: ApiFailed,
  mode: "queue",
  invalidates: ({ courseId, skillId }) => touched(courseId, skillId)
}) {
  static readonly layer = this.toLayer(api(({ raiseLevel }) => raiseLevel))
}

/** Takes a check out of the learner's level, for good. The list shows it struck through at once. */
export class VoidCheck extends Command.Service<VoidCheck>()("tutor/tui/VoidCheck", {
  args: { courseId: CourseId, skillId: SkillId, checkId: EventId },
  error: ApiFailed,
  mode: "queue",
  optimistic: ({ checkId, courseId, skillId }) => [
    GetSkillHistory.patch({ courseId, skillId }, (history) => ({
      ...history,
      checks: history.checks.map((check) => (check.checkId === checkId ? { ...check, voided: true } : check))
    }))
  ],
  invalidates: ({ courseId, skillId }) => touched(courseId, skillId)
}) {
  static readonly layer = this.toLayer(
    api(
      ({ voidCheck }) =>
        ({ checkId }) =>
          voidCheck(checkId)
    )
  )
}

/** Changes the agent's grade of a check to the learner's. */
export class CorrectGrade extends Command.Service<CorrectGrade>()("tutor/tui/CorrectGrade", {
  args: { courseId: CourseId, skillId: SkillId, checkId: EventId, outcome: Outcome, reason: Schema.String },
  success: Schema.Struct({ to: Outcome, at: Schema.DateTimeUtc }),
  error: ApiFailed,
  mode: "queue",
  invalidates: ({ courseId, skillId }) => touched(courseId, skillId)
}) {
  static readonly layer = this.toLayer(
    api(
      ({ correctGrade }) =>
        ({ checkId, outcome, reason }) =>
          Effect.andThen(
            correctGrade({ checkId, outcome, reason }),
            Effect.map(DateTime.now, (at) => ({ to: outcome, at }))
          )
    )
  )
}

export const WritesLive = Layer.mergeAll(
  StartOwnCourse.layer,
  CopyCourse.layer,
  RaiseLevel.layer,
  VoidCheck.layer,
  CorrectGrade.layer
)
