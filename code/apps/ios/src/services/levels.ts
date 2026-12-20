/**
 * The writes a skill's screen makes: asking for the next level, taking a
 * check out, and changing a grade. Each carries a new event id, so a retry of
 * the same write is recognised and not done twice.
 */
import { CourseId, EventId, Level, levelMeanings, Outcome, SkillId } from "@tutor/domain"
import { DateTime, Effect, Schema } from "effect"
import { HttpClient } from "effect/http"
import { Command } from "effect/ui"
import { ApiClient, ApiFailed, asApiFailed, send, voidCall } from "./api.ts"
import { GetHistory } from "./history.ts"
import { newEventId } from "./ids.ts"
import { GetCourse, GetDueReviews, GetSkillHistory, ListCourses } from "./queries.ts"

/** What asking for a higher level came to. A refusal says what's missing, in the words an agent gets. */
export const RaiseOutcome = Schema.TaggedUnion({
  Raised: { to: Level },
  NotEarned: { missing: Schema.Array(Schema.String) },
  /** The level moved since the screen read it. */
  Stale: { current: Level }
})
export type RaiseOutcome = typeof RaiseOutcome.Type

const TOP = levelMeanings.length - 1

/** What a skill's level feeds: the course, its skill, the lists on Today, and History. */
const touched = (courseId: CourseId, skillId: SkillId) => [
  GetCourse.entry({ courseId }),
  GetSkillHistory.entry({ courseId, skillId }),
  ListCourses,
  GetDueReviews,
  GetHistory
]

/**
 * "I know this, raise it", one level at a time. A level changes inside a
 * session, so the screen opens one for the request and closes it again,
 * whatever the answer.
 */
export class RaiseLevel extends Command.Service<RaiseLevel>()("tutor/ios/RaiseLevel", {
  args: { courseId: CourseId, skillId: SkillId, expectedLevel: Level },
  success: RaiseOutcome,
  error: ApiFailed,
  mode: "queue",
  invalidates: ({ courseId, skillId }) => touched(courseId, skillId)
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      ApiClient,
      (client) =>
        ({ courseId, expectedLevel, skillId }) =>
          Effect.gen(function* () {
            const started = { eventId: yield* newEventId, courseId }
            const { sessionId } = yield* client.write.start_session({ payload: started })
            const close = Effect.flatMap(newEventId, (eventId) =>
              client.write.end_session({ payload: { eventId, sessionId } })
            ).pipe(Effect.ignore)
            const to = Level.make(Math.min(TOP, expectedLevel + 1))
            const payload = { eventId: yield* newEventId, sessionId, skillId, expectedLevel, to }
            const { level } = yield* client.write.request_level_change({ payload }).pipe(Effect.ensuring(close))
            return RaiseOutcome.cases.Raised.make({ to: level })
          }).pipe(
            Effect.catchTags({
              LevelChangeNotEarned: ({ missing }) => Effect.succeed(RaiseOutcome.cases.NotEarned.make({ missing })),
              StaleLevel: ({ current }) => Effect.succeed(RaiseOutcome.cases.Stale.make({ current }))
            }),
            asApiFailed
          )
    )
  )
}

/** Takes a check out of the learner's level, for good. The list shows it struck through at once. */
export class VoidCheck extends Command.Service<VoidCheck>()("tutor/ios/VoidCheck", {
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
    Effect.map(
      ApiClient,
      (client) =>
        ({ checkId }) =>
          Effect.flatMap(newEventId, (eventId) => client.manage.void_check({ payload: { eventId, checkId } })).pipe(
            Effect.asVoid,
            asApiFailed
          )
    )
  )
}

/** The grade the learner gave in place of the agent's, and when. */
export const GradeCorrected = Schema.Struct({ to: Outcome, at: Schema.DateTimeUtc })

/**
 * Changes the agent's grade of a check to the learner's, at
 * `POST /api/checks/:checkId/correct`. A server without the route answers
 * 404, and the screen says it can't be changed here yet.
 */
export class CorrectGrade extends Command.Service<CorrectGrade>()("tutor/ios/CorrectGrade", {
  args: { courseId: CourseId, skillId: SkillId, checkId: EventId, outcome: Outcome, reason: Schema.String },
  success: GradeCorrected,
  error: ApiFailed,
  mode: "queue",
  invalidates: ({ courseId, skillId }) => touched(courseId, skillId)
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      HttpClient.HttpClient,
      (http) =>
        ({ checkId, outcome, reason }) =>
          Effect.gen(function* () {
            const eventId = yield* newEventId
            const why = reason.trim()
            const body = why === "" ? { eventId, outcome } : { eventId, outcome, reason: why }
            yield* voidCall(send("POST", `/api/checks/${encodeURIComponent(checkId)}/correct`, body))
            return { to: outcome, at: yield* DateTime.now }
          }).pipe(Effect.provideService(HttpClient.HttpClient, http))
    )
  )
}
