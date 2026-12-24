/** The shared catalogue, the two ways to start a course, and what the learner changes in one. */
import { ApiFailed, asApiFailed } from "@tutor/core/client"
import { CourseId, EventId, Level, levelMeanings, Name, Outcome, SkillId } from "@tutor/domain"
import { DateTime, Effect, Layer, Option, Schema } from "effect"
import { Command, Query } from "effect/ui"
import { MAX_GOAL } from "@tutor/core/capabilities/authoring"
import { CataloguePage } from "@tutor/core/capabilities/catalogue"
import { apiCommand, apiQuery, calling } from "./api.ts"
import { newEventId } from "./ids.ts"
import { GetCourse, GetCourseLearners, GetDueReviews, GetHistory, GetSkillHistory, ListCourses } from "./reads.ts"

/** The most one search asks for: a learner's words, not a page of them. */
export const MOST_QUERY = 200

/** Public courses whose title or description has every word of the query. */
export class BrowseCatalogue extends Query.Service<BrowseCatalogue>()("tutor/BrowseCatalogue", {
  args: { query: Schema.String },
  success: CataloguePage,
  error: ApiFailed,
  staleTime: "1 minute"
}) {
  static readonly layer = this.toLayer(
    calling(({ open }, { query }) => open.browse_courses({ query: { query: query.trim().slice(0, MOST_QUERY) } }))
  )
}

/** One shared course, for the page that offers to start it. */
export class GetSharedCourse extends apiQuery<GetSharedCourse>()("open", "get_shared_course", {
  staleTime: "1 minute"
}) {}

/** A course id from the words of a goal: "Plato's Meno" becomes `platos-meno-3f9a`. */
export const courseIdFor = (goal: string, suffix: string) => {
  const words = goal
    .toLowerCase()
    .normalize("NFKD")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
  return [words === "" ? "course" : words, suffix].join("-")
}

/** The most a course's title holds. */
const TITLE = 120
const started = () => [ListCourses, GetDueReviews]

/** Why our model didn't plan a course: nobody pays for it, or the learner's own key was refused. */
const UNPAID = ["NotEntitled", "BudgetExhausted", "ByoKeyRejected"]
const titleOf = (goal: string) =>
  Option.getOrElse(Schema.decodeOption(Name)(goal.slice(0, TITLE)), () => Name.make("A new course"))

/**
 * A course of the learner's own, from what they want to learn. Our model plans its skills. When nobody pays for that, it
 * starts as one skill named for the goal, and the learner's agent maps out the rest in the first session.
 */
export class StartOwnCourse extends Command.Service<StartOwnCourse>()("tutor/StartOwnCourse", {
  args: { goal: Schema.String },
  success: Schema.Struct({ courseId: CourseId }),
  error: ApiFailed,
  mode: "queue",
  invalidates: started
}) {
  static readonly layer = this.toLayer(
    calling(({ write }, { goal }) =>
      Effect.gen(function* () {
        const wanted = goal.trim().slice(0, MAX_GOAL)
        const { skills, title } = yield* write.draft_course({ payload: { goal: wanted } }).pipe(
          asApiFailed,
          Effect.catchIf(
            ({ reason = "" }) => UNPAID.includes(reason),
            () => {
              const name = titleOf(wanted)
              return Effect.succeed({ title: name, skills: [{ id: SkillId.make("start"), name, prerequisites: [] }] })
            }
          )
        )
        const eventId = yield* newEventId
        const courseId = CourseId.make(courseIdFor(title, eventId.slice(0, 4)))
        yield* write.create_course({ payload: { eventId, courseId, title, skills } })
        return { courseId }
      })
    )
  )
}

/** Starts a shared course: the learner gets its skill map as it is now. */
export class CopyCourse extends apiCommand<CopyCourse>()("write", "copy_course", {
  mode: "queue",
  invalidates: started
}) {}

/** Says who can open one of the learner's own courses, and shares it as it is now. */
export class PublishCourse extends apiCommand<PublishCourse>()("manage", "publish_course", {
  mode: "switch",
  invalidates: ({ courseId }) => [
    GetSharedCourse.entry({ courseId }),
    GetCourseLearners.entry({ courseId }),
    BrowseCatalogue
  ]
}) {}

/** What asking for a higher level came to. A refusal says what's missing, in the words an agent gets. */
export const RaiseOutcome = Schema.TaggedUnion({
  Raised: { to: Level },
  NotEarned: { missing: Schema.Array(Schema.String) },
  /** The level moved since the screen read it. */
  Stale: { current: Level }
})
export type RaiseOutcome = typeof RaiseOutcome.Type

const TOP = levelMeanings.length - 1
const skill = { courseId: CourseId, skillId: SkillId }
type Skill = Schema.Struct.Type<typeof skill>

/** What a skill's level feeds: the course, its skill, the lists on Today, and History. */
const touched = ({ courseId, skillId }: Skill) => [
  GetCourse.entry({ courseId }),
  GetSkillHistory.entry({ courseId, skillId }),
  ListCourses,
  GetDueReviews,
  GetHistory
]

/**
 * "I know this, raise it", one level at a time. A level changes inside a session, so this opens one for the request
 * and closes it again, whatever the answer.
 */
export class RaiseLevel extends Command.Service<RaiseLevel>()("tutor/RaiseLevel", {
  args: { ...skill, expectedLevel: Level },
  success: RaiseOutcome,
  error: ApiFailed,
  mode: "queue",
  invalidates: touched
}) {
  static readonly layer = this.toLayer(
    calling(({ write }, { courseId, expectedLevel, skillId }) =>
      Effect.gen(function* () {
        const { sessionId } = yield* write.start_session({ payload: { eventId: yield* newEventId, courseId } })
        const close = Effect.flatMap(newEventId, (eventId) =>
          write.end_session({ payload: { eventId, sessionId } })
        ).pipe(Effect.ignore)
        const to = Level.make(Math.min(TOP, expectedLevel + 1))
        const payload = { eventId: yield* newEventId, sessionId, skillId, expectedLevel, to }
        const { level } = yield* write.request_level_change({ payload }).pipe(Effect.ensuring(close))
        return RaiseOutcome.cases.Raised.make({ to: level })
      }).pipe(
        Effect.catchTags({
          LevelChangeNotEarned: ({ missing }) => Effect.succeed(RaiseOutcome.cases.NotEarned.make({ missing })),
          StaleLevel: ({ current }) => Effect.succeed(RaiseOutcome.cases.Stale.make({ current }))
        })
      )
    )
  )
}

/** Takes a check out of the learner's level, for good. The list shows it struck through at once. */
export class VoidCheck extends apiCommand<VoidCheck>()("manage", "void_check", {
  mode: "queue",
  also: skill,
  optimistic: ({ checkId, courseId, skillId }) => [
    GetSkillHistory.patch({ courseId, skillId }, (history) => ({
      ...history,
      checks: history.checks.map((check) => (check.checkId === checkId ? { ...check, voided: true } : check))
    }))
  ],
  invalidates: touched
}) {}

/** Changes the agent's grade of a check to the learner's. The first grade stays on record. */
export class CorrectGrade extends Command.Service<CorrectGrade>()("tutor/CorrectGrade", {
  args: { ...skill, checkId: EventId, outcome: Outcome, reason: Schema.String },
  /** `checkId` is where the check is recorded now. */
  success: Schema.Struct({ checkId: EventId, to: Outcome, at: Schema.DateTimeUtc }),
  error: ApiFailed,
  mode: "queue",
  invalidates: touched
}) {
  static readonly layer = this.toLayer(
    calling(({ manage }, { checkId, outcome, reason }) =>
      Effect.gen(function* () {
        const why = reason.trim()
        const payload = { eventId: yield* newEventId, outcome, ...(why === "" ? {} : { reason: why }) }
        const corrected = yield* manage.correct_grade({ params: { checkId }, payload })
        return { checkId: corrected.checkId, to: corrected.to, at: yield* DateTime.now }
      })
    )
  )
}

/** The catalogue, sharing a course in it, and starting one. */
export const CatalogueLive = Layer.mergeAll(
  BrowseCatalogue.layer,
  GetSharedCourse.layer,
  StartOwnCourse.layer,
  CopyCourse.layer,
  PublishCourse.layer
)
/** What the learner changes about one skill. */
export const LevelsLive = Layer.mergeAll(RaiseLevel.layer, VoidCheck.layer, CorrectGrade.layer)
