/**
 * The tutor's API as the screens use it: the typed contracts where the server
 * has one, and the web app's own routes for the rest. Every call fails with
 * the one error a screen can explain.
 */
import { Context, Effect, Layer, Schema } from "effect"
import { SecureRandom } from "effect/crypto"
import { HttpClient } from "effect/http"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import { TutorApi } from "@tutor/core/api"
import { CataloguePage, type CatalogueEntry, SharedCourse } from "@tutor/core/capabilities/catalogue"
import { FoundPassages, PassageView } from "@tutor/core/capabilities/corpus"
import type { CourseList } from "@tutor/core/capabilities/courses"
import { SourceView } from "@tutor/core/ports/CorpusSearch"
import { AnswerSubmitted, CourseStage, type SteerSession, type SubmitAnswer } from "@tutor/core/ports/StageStore"
import type { CourseView, DueReviews, SkillHistory } from "@tutor/core/views"
import {
  Agent,
  CourseId,
  EventId,
  type EventRecord,
  Level,
  levelMeanings,
  Name,
  type Outcome,
  SkillId
} from "@tutor/domain"
import { type NodeId, OwnNode, StageSteer } from "@tutor/domain/beat"
import { ApiFailed, asApiFailed, get, id, jsonCall, send, voidCall } from "./http.ts"

/** Who the token belongs to. `null` when the server doesn't say. */
export const Me = Schema.Struct({ email: Schema.NullOr(Schema.String) })
export type Me = typeof Me.Type

/** The agents that can reach the learner's courses, the latest let in first, and the address to give another. */
export const Agents = Schema.Struct({ agents: Schema.Array(Agent), address: Schema.String })
export type Agents = typeof Agents.Type

/** What asking for a higher level came to. A refusal says what's missing, in the words an agent gets. */
export const RaiseOutcome = Schema.TaggedUnion({
  Raised: { to: Level },
  NotEarned: { missing: Schema.Array(Schema.String) },
  /** The level moved since the screen read it. */
  Stale: { current: Level }
})
export type RaiseOutcome = typeof RaiseOutcome.Type

/** As many due reviews, and checks of one skill, as one answer holds. */
export const MOST_DUE = 100
const MOST_CHECKS = 50
/** The most one page of the record holds, and a bound on the pages read. */
const PAGE = 500
const MOST_PAGES = 200
const TOP = levelMeanings.length - 1
/** The most a course's title holds. */
const TITLE = 120

/** A course id from the words of a goal: "Plato's Meno" becomes `platos-meno-3f9a`. */
const courseIdFor = (goal: string, suffix: string) => {
  const words = goal
    .toLowerCase()
    .normalize("NFKD")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
  return [words === "" ? "course" : words, suffix].join("-")
}

/** A course with no session open, and nothing of the learner's on its map. */
export const emptyStage = (courseId: CourseId): CourseStage => ({
  courseId,
  sessionId: null,
  beats: [],
  ownNodes: [],
  pendingAnswer: null,
  steer: null
})

interface SkillOf {
  readonly courseId: CourseId
  readonly skillId: SkillId
}
interface SourceOf {
  readonly courseId: CourseId
  readonly sourceId: string
}
type Call<A> = Effect.Effect<A, ApiFailed>

export class TutorTuiApi extends Context.Service<
  TutorTuiApi,
  {
    readonly me: Call<Me>
    readonly agents: Call<Agents>
    readonly courses: Call<CourseList>
    readonly due: Call<DueReviews>
    readonly course: (courseId: CourseId) => Call<CourseView>
    readonly skillHistory: (skill: SkillOf) => Call<SkillHistory>
    /** Every event recorded about the learner, oldest first. */
    readonly events: Call<ReadonlyArray<EventRecord>>
    readonly browse: (query: string) => Call<{ readonly courses: ReadonlyArray<CatalogueEntry> }>
    readonly sharedCourse: (courseId: CourseId) => Call<CatalogueEntry>
    /** Makes a course of the learner's own, with one skill named for the goal. The first session maps out the rest. */
    readonly startOwn: (goal: string) => Call<{ readonly courseId: CourseId }>
    readonly copyCourse: (courseId: CourseId) => Call<{ readonly courseId: CourseId }>
    readonly raiseLevel: (asked: SkillOf & { readonly expectedLevel: Level }) => Call<RaiseOutcome>
    readonly voidCheck: (checkId: EventId) => Call<void>
    readonly correctGrade: (change: {
      readonly checkId: EventId
      readonly outcome: Outcome
      readonly reason: string
    }) => Call<void>
    readonly stage: (courseId: CourseId) => Call<CourseStage>
    readonly answer: (courseId: CourseId, answer: SubmitAnswer) => Call<AnswerSubmitted>
    readonly steer: (courseId: CourseId, steer: SteerSession) => Call<StageSteer>
    readonly removeOwnNode: (courseId: CourseId, nodeId: NodeId) => Call<OwnNode>
    readonly sources: (courseId: CourseId) => Call<ReadonlyArray<SourceView>>
    readonly passage: (of: SourceOf & { readonly ref: string }) => Call<typeof PassageView.Type>
    readonly searchTexts: (of: {
      readonly courseId: CourseId
      readonly query: string
    }) => Call<typeof FoundPassages.Type>
    /** A new id for a write, so sending the same one again counts once. */
    readonly newEventId: Effect.Effect<EventId>
  }
>()("@tutor/tui/api/TutorTuiApi") {
  static readonly layerHttp = Layer.effect(
    TutorTuiApi,
    Effect.gen(function* () {
      const http = yield* HttpClient.HttpClient
      const random = yield* SecureRandom.SecureRandom
      const { manage, read, write } = yield* HttpApiClient.make(TutorApi)
      const on = <A>(effect: Effect.Effect<A, ApiFailed, HttpClient.HttpClient>) =>
        Effect.provideService(effect, HttpClient.HttpClient, http)
      const newEventId = Effect.map(random.uuidV4(), (uuid) => EventId.make(uuid))
      const session = (courseId: CourseId, rest: string) => `/api/sessions/${id(courseId)}/${rest}`
      const texts = (courseId: CourseId, rest: string) => `/api/courses/${id(courseId)}/${rest}`

      const events = Effect.gen(function* () {
        const all: Array<EventRecord> = []
        let afterSeq: number | null | undefined = undefined
        for (let page = 0; page < MOST_PAGES && afterSeq !== null; page++) {
          const query: { readonly limit: number; readonly afterSeq?: number } =
            afterSeq === undefined ? { limit: PAGE } : { limit: PAGE, afterSeq }
          const answer = yield* manage.export_my_data({ query })
          all.push(...answer.events)
          afterSeq = answer.nextAfterSeq
        }
        return all
      })

      const startOwn = Effect.fn("TutorTuiApi.startOwn")(function* (goal: string) {
        const eventId = yield* newEventId
        const title = goal.trim().slice(0, TITLE)
        const courseId = CourseId.make(courseIdFor(title, eventId.slice(0, 4)))
        const skills = [{ id: SkillId.make("start"), name: Name.make(title), prerequisites: [] }]
        yield* write.create_course({ payload: { eventId, courseId, title: Name.make(title), skills } })
        return { courseId }
      })

      /** A level changes inside a session, so this opens one for the request and closes it again, whatever the answer. */
      const raiseLevel = Effect.fn("TutorTuiApi.raiseLevel")(
        function* ({ courseId, expectedLevel, skillId }: SkillOf & { readonly expectedLevel: Level }) {
          const { sessionId } = yield* write.start_session({ payload: { eventId: yield* newEventId, courseId } })
          const close = Effect.flatMap(newEventId, (eventId) =>
            write.end_session({ payload: { eventId, sessionId } })
          ).pipe(Effect.ignore)
          const to = Level.make(Math.min(TOP, expectedLevel + 1))
          const payload = { eventId: yield* newEventId, sessionId, skillId, expectedLevel, to }
          const { level } = yield* write.request_level_change({ payload }).pipe(Effect.ensuring(close))
          return RaiseOutcome.cases.Raised.make({ to: level })
        },
        Effect.catchTags({
          LevelChangeNotEarned: ({ missing }) => Effect.succeed(RaiseOutcome.cases.NotEarned.make({ missing })),
          StaleLevel: ({ current }) => Effect.succeed(RaiseOutcome.cases.Stale.make({ current }))
        })
      )

      const Details = Schema.Struct({ course: SharedCourse, sources: Schema.Array(SourceView) })
      const Sources = Schema.Struct({ sources: Schema.Array(SourceView) })
      const Copied = Schema.Struct({ courseId: CourseId })

      return {
        me: on(jsonCall(Me, get("/api/me"))),
        agents: on(jsonCall(Agents, get("/api/agents"))),
        courses: asApiFailed(read.list_courses()),
        due: asApiFailed(read.get_due_reviews({ query: { limit: MOST_DUE } })),
        course: (courseId) => asApiFailed(read.get_course({ params: { courseId } })),
        skillHistory: (skill) => asApiFailed(read.get_skill_history({ query: { ...skill, limit: MOST_CHECKS } })),
        events: asApiFailed(events),
        browse: (query) =>
          on(jsonCall(CataloguePage, get(query === "" ? "/api/catalogue" : `/api/catalogue?q=${id(query)}`))),
        sharedCourse: (courseId) =>
          on(
            Effect.map(jsonCall(Details, get(`/api/catalogue/${id(courseId)}`)), ({ course, sources }) => ({
              courseId: course.courseId,
              title: course.title,
              description: course.description,
              version: course.version,
              skills: course.skills.length,
              sources: sources.length
            }))
          ),
        startOwn: (goal) => asApiFailed(startOwn(goal)),
        copyCourse: (courseId) =>
          Effect.flatMap(newEventId, (eventId) =>
            on(jsonCall(Copied, send("POST", `/api/catalogue/${id(courseId)}/copy`, { eventId })))
          ),
        raiseLevel: (asked) => asApiFailed(raiseLevel(asked)),
        voidCheck: (checkId) =>
          Effect.flatMap(newEventId, (eventId) => manage.void_check({ payload: { eventId, checkId } })).pipe(
            Effect.asVoid,
            asApiFailed
          ),
        correctGrade: ({ checkId, outcome, reason }) =>
          Effect.flatMap(newEventId, (eventId) => {
            const why = reason.trim()
            const body = why === "" ? { eventId, outcome } : { eventId, outcome, reason: why }
            return on(voidCall(send("POST", `/api/checks/${id(checkId)}/correct`, body)))
          }),
        stage: (courseId) =>
          on(jsonCall(CourseStage, get(session(courseId, "stage")))).pipe(
            // The course says whether it's there. A server with no stage for it has nothing to show on one.
            Effect.catchIf(
              ({ status }) => status === 404,
              () => Effect.succeed(emptyStage(courseId))
            )
          ),
        answer: (courseId, answer) => on(jsonCall(AnswerSubmitted, send("POST", session(courseId, "answers"), answer))),
        steer: (courseId, steer) => on(jsonCall(StageSteer, send("POST", session(courseId, "steer"), steer))),
        removeOwnNode: (courseId, nodeId) =>
          on(jsonCall(OwnNode, send("DELETE", session(courseId, `own-nodes/${id(nodeId)}`)))),
        sources: (courseId) =>
          on(Effect.map(jsonCall(Sources, get(texts(courseId, "sources"))), ({ sources }) => sources)),
        passage: ({ courseId, ref, sourceId }) =>
          on(jsonCall(PassageView, get(texts(courseId, `sources/${id(sourceId)}/passage?ref=${id(ref)}`)))),
        searchTexts: ({ courseId, query }) =>
          on(jsonCall(FoundPassages, get(texts(courseId, `corpus/search?q=${id(query)}`)))),
        newEventId
      }
    })
  ).pipe(Layer.provide(SecureRandom.layerWebCrypto))
}
