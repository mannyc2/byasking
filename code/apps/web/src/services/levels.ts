import { CourseId, EventId, Level, levelMeanings, Outcome, SkillId } from "@tutor/domain"
import { DateTime, Effect, Layer, Schema } from "effect"
import { SecureRandom } from "effect/crypto"
import { HttpClient } from "effect/http"
import { Command } from "effect/ui"
import { ApiClient, ApiFailed, asApiFailed } from "./apiClient.ts"
import { GetHistory } from "./history.ts"
import { send, voidCall } from "./http.ts"
import { GetCourse, GetDueReviews, GetSkillHistory, ListCourses } from "./queries.ts"

/** A new id for each write, so a retry of the same one is recognised and not done twice. */
export const newEventId = Effect.flatMap(SecureRandom.SecureRandom, (random) =>
  Effect.map(random.uuidV4(), (id) => EventId.make(id))
)

/** What asking for a higher level came to. A refusal says what's missing, in the words an agent gets. */
export const RaiseOutcome = Schema.TaggedUnion({
  Raised: { to: Level },
  NotEarned: { missing: Schema.Array(Schema.String) },
  /** The level moved since the page read it. */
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
 * "I know this, raise it", one level at a time. A level changes inside a session, so the page opens one for the
 * request and closes it again, whatever the answer.
 */
export class RaiseLevel extends Command.Service<RaiseLevel>()("tutor/web/RaiseLevel", {
  args: { courseId: CourseId, skillId: SkillId, expectedLevel: Level },
  success: RaiseOutcome,
  error: ApiFailed,
  mode: "queue",
  invalidates: ({ courseId, skillId }) => touched(courseId, skillId)
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ApiClient
      const random = yield* SecureRandom.SecureRandom
      const eventId = Effect.provideService(newEventId, SecureRandom.SecureRandom, random)
      return ({ courseId, expectedLevel, skillId }) =>
        Effect.gen(function* () {
          const { sessionId } = yield* client.write.start_session({ payload: { eventId: yield* eventId, courseId } })
          const close = Effect.flatMap(eventId, (id) =>
            client.write.end_session({ payload: { eventId: id, sessionId } })
          ).pipe(Effect.ignore)
          const to = Level.make(Math.min(TOP, expectedLevel + 1))
          const payload = { eventId: yield* eventId, sessionId, skillId, expectedLevel, to }
          const { level } = yield* client.write.request_level_change({ payload }).pipe(Effect.ensuring(close))
          return RaiseOutcome.cases.Raised.make({ to: level })
        }).pipe(
          Effect.catchTags({
            LevelChangeNotEarned: ({ missing }) => Effect.succeed(RaiseOutcome.cases.NotEarned.make({ missing })),
            StaleLevel: ({ current }) => Effect.succeed(RaiseOutcome.cases.Stale.make({ current }))
          }),
          asApiFailed
        )
    })
  ).pipe(Layer.provide(SecureRandom.layerWebCrypto))
}

/** Takes a check out of the learner's level, for good. The list shows it struck through at once. */
export class VoidCheck extends Command.Service<VoidCheck>()("tutor/web/VoidCheck", {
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
    Effect.gen(function* () {
      const client = yield* ApiClient
      const random = yield* SecureRandom.SecureRandom
      return ({ checkId }) =>
        Effect.flatMap(Effect.provideService(newEventId, SecureRandom.SecureRandom, random), (eventId) =>
          client.manage.void_check({ payload: { eventId, checkId } })
        ).pipe(Effect.asVoid, asApiFailed)
    })
  ).pipe(Layer.provide(SecureRandom.layerWebCrypto))
}

/** The grade the learner gave in place of the agent's, and when. */
export const GradeCorrected = Schema.Struct({ to: Outcome, at: Schema.DateTimeUtc })

/**
 * Changes the agent's grade of a check to the learner's. Its route, `POST /api/checks/:checkId/correct`, comes with
 * Wave 3's lifecycle work: until then the server answers 404, and the page says it can't be changed yet.
 */
export class CorrectGrade extends Command.Service<CorrectGrade>()("tutor/web/CorrectGrade", {
  args: { courseId: CourseId, skillId: SkillId, checkId: EventId, outcome: Outcome, reason: Schema.String },
  success: GradeCorrected,
  error: ApiFailed,
  mode: "queue",
  invalidates: ({ courseId, skillId }) => touched(courseId, skillId)
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const http = yield* HttpClient.HttpClient
      const random = yield* SecureRandom.SecureRandom
      return ({ checkId, outcome, reason }) =>
        Effect.gen(function* () {
          const eventId = yield* newEventId
          const why = reason.trim()
          const body = why === "" ? { eventId, outcome } : { eventId, outcome, reason: why }
          yield* voidCall(send("POST", `/api/checks/${encodeURIComponent(checkId)}/correct`, body))
          return { to: outcome, at: yield* DateTime.now }
        }).pipe(
          Effect.provideService(HttpClient.HttpClient, http),
          Effect.provideService(SecureRandom.SecureRandom, random)
        )
    })
  ).pipe(Layer.provide(SecureRandom.layerWebCrypto))
}
