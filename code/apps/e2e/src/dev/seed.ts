import { Duration, Effect, Redacted, Schema, type Scope } from "effect"
import { SecureRandom } from "effect/crypto"
import { HttpClient, HttpClientResponse, HttpServerRequest, HttpServerResponse } from "effect/http"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import { learnerOf } from "@tutor/api/auth/d1Session"
import type { Principal } from "@tutor/core"
import { TutorApi } from "@tutor/core/api"
import { CorpusSearch } from "@tutor/core/ports/CorpusSearch"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { seedStarterCatalogue } from "@tutor/course/seeds/catalogueSeed"
import { menoBeats } from "@tutor/course/seeds/library/menoBeats"
import { draftOf } from "@tutor/course/studio/beatPayload"
import {
  type CheckKind,
  type Confidence,
  CourseId,
  EventId,
  HintCount,
  LearnerId,
  Level,
  type MisconceptionCode,
  type Outcome,
  SkillId,
  TokenId
} from "@tutor/domain"
import { AnswerText, BeatDraft } from "@tutor/domain/beat"
import { learnerPorts } from "@tutor/learner-store"
import { USERS } from "../directory.ts"
import type { learnerObjects } from "@tutor/api/testing/learnerObjects"
import type { Api } from "./browser.ts"
import type { DevClock } from "./clock.ts"
import { cookieFor } from "./signIn.ts"

const ORIGIN = "http://localhost"
const MENO = CourseId.make("plato-meno-70-86")
const EUCLID = CourseId.make("euclid-elements-1")
const LOGIC = CourseId.make("everyday-logic")

const SHOWN = [
  { name: "Priya", skill: "doubling", learned: 4 },
  { name: "Tomás", skill: "paradox", learned: 2 },
  { name: "Wren", skill: "paradox", learned: 2 }
]

const eventId = Effect.flatMap(SecureRandom.SecureRandom, (random) =>
  Effect.map(random.uuidV4(), (id) => EventId.make(id))
)
const daysAgo = (days: number, hours = 0) => Duration.toMillis(Duration.days(days)) + hours * 3_600_000

/** What the routes need beside the request at hand. */
type ApiServices = Exclude<Effect.Services<Api>, HttpServerRequest.HttpServerRequest | Scope.Scope>

const decodeDraft = Schema.decodeUnknownEffect(BeatDraft)

/** The typed client as a page of one person's own calls it: over the real routes, signed in at `at`. */
const pageOf = (app: Api, email: string, at: number) =>
  Effect.flatMap(Effect.context<ApiServices>(), (services) => {
    const httpClient = HttpClient.make((request) => {
      const { body, headers, method, url } = request
      const sent = new Request(url, {
        method,
        headers: { ...headers, cookie: cookieFor(email, at), origin: ORIGIN, "sec-fetch-site": "same-origin" },
        ...(body._tag === "Uint8Array" ? { body: new Uint8Array(body.body) } : {})
      })
      return app.pipe(
        Effect.provideService(HttpServerRequest.HttpServerRequest, HttpServerRequest.fromWeb(sent)),
        Effect.map((response) => HttpClientResponse.fromWeb(request, HttpServerResponse.toWeb(response))),
        Effect.scoped,
        Effect.orDie,
        Effect.provideContext(services)
      )
    })
    return HttpApiClient.makeWith(TutorApi, { httpClient, baseUrl: ORIGIN })
  })

interface Answered {
  readonly skill: string
  readonly kind?: CheckKind
  readonly outcome?: Outcome
  readonly prompted?: boolean
  readonly hints?: number
  readonly confidence?: Confidence
  readonly misconceptions?: ReadonlyArray<MisconceptionCode>
  readonly resolved?: ReadonlyArray<MisconceptionCode>
}

/** Two right answers, the second unprompted, which is what a level asks for. */
const twice = (skill: string, kind: CheckKind = "practice"): ReadonlyArray<Answered> => [
  { skill, kind, prompted: true, hints: 1, confidence: "medium" },
  { skill, kind, confidence: "high" }
]

export interface SeedParts {
  readonly app: Api
  readonly clock: DevClock
  readonly objects: ReturnType<typeof learnerObjects>
  readonly now: number
}

/**
 * The starter catalogue, and Ada: two weeks into the Meno with Claude Code, a session open on her stage, reviews due,
 * Euclid begun, and a course of her own that she shares. Bob has copied it and done nothing else. Anyone else who signs
 * in is new.
 */
export const seed = ({ app, clock, now, objects }: SeedParts) =>
  Effect.gen(function* () {
    yield* clock.runBehind(daysAgo(16))
    yield* seedStarterCatalogue(yield* CourseStore, yield* CorpusSearch)

    const { ada, bob } = USERS
    const joined = now - daysAgo(16)
    const learner = yield* learnerOf(ada)
    const page = yield* pageOf(app, ada.email, joined)
    yield* page.manage.update_settings({
      payload: { name: "Ada", timeZone: "America/New_York", nudgesEnabled: true }
    })
    const laptop = yield* page.manage.create_token({
      payload: { name: "Laptop", agent: "claude_code", scopes: ["tutor:read", "tutor:write"] }
    })
    yield* page.manage.save_key({
      payload: { key: Redacted.make("sk-ant-api03-a-dev-key-that-reaches-nobody-0000-dev0") }
    })

    const claudeCode: Principal = {
      ...learner,
      tokenId: TokenId.make(laptop.tokenId),
      client: "personal",
      agent: "claude_code",
      scopes: ["tutor:read", "tutor:write"]
    }
    const { stage, store } = learnerPorts(objects.object(learner.learnerId), claudeCode)

    /** One sitting with Claude Code, however long ago: each answer checked, and each level asked for once it's earned. */
    const sitting = Effect.fnUntraced(function* (courseId: CourseId, ago: number, answers: ReadonlyArray<Answered>) {
      yield* clock.runBehind(ago)
      const { sessionId } = yield* store.startSession({ eventId: yield* eventId, courseId })
      for (const [n, answer] of answers.entries()) {
        yield* clock.runBehind(ago - (n + 1) * 240_000)
        const skillId = SkillId.make(answer.skill)
        const outcome = answer.outcome ?? "correct"
        const { level, raiseEligible } = yield* store.recordCheck(
          {
            eventId: yield* eventId,
            sessionId,
            skillId,
            kind: answer.kind ?? "practice",
            outcome,
            prompted: answer.prompted ?? false,
            hintCount: HintCount.make(answer.hints ?? 0),
            targetLevel: Level.make(1),
            confidence: answer.confidence,
            misconceptions: answer.misconceptions,
            resolvedMisconceptions: answer.resolved
          },
          { outcome, grader: { _tag: "Agent" } }
        )
        if (raiseEligible) {
          yield* store.requestLevelChange({
            eventId: yield* eventId,
            sessionId,
            skillId,
            expectedLevel: level,
            to: Level.make(level + 1)
          })
        }
      }
      yield* store.endSession({ eventId: yield* eventId, sessionId })
    })

    yield* page.write.copy_course({ params: { courseId: MENO }, payload: { eventId: yield* eventId } })
    yield* sitting(MENO, daysAgo(16), [
      { skill: "definitions", kind: "diagnostic", outcome: "partial", confidence: "high" },
      ...twice("definitions")
    ])
    yield* sitting(MENO, daysAgo(14, 3), [...twice("definitions"), ...twice("refutation")])
    yield* page.write.copy_course({ params: { courseId: EUCLID }, payload: { eventId: yield* eventId } })
    yield* sitting(EUCLID, daysAgo(12), [
      ...twice("first-principles"),
      { skill: "prop-1", outcome: "wrong", confidence: "high", misconceptions: ["measures_instead_of_proving"] }
    ])
    yield* sitting(MENO, daysAgo(9, 1), [
      ...twice("definitions", "review"),
      ...twice("refutation"),
      ...twice("paradox")
    ])
    yield* sitting(EUCLID, daysAgo(7), [
      ...twice("prop-1").map((answer, n) =>
        n === 1 ? { ...answer, resolved: ["measures_instead_of_proving"] } : answer
      ),
      ...twice("first-principles", "review")
    ])
    yield* sitting(MENO, daysAgo(4, 2), [
      ...twice("definitions", "review"),
      ...twice("refutation", "review"),
      ...twice("paradox")
    ])
    yield* clock.runBehind(daysAgo(3))
    yield* page.write.create_course({
      payload: {
        eventId: yield* eventId,
        courseId: LOGIC,
        title: "Everyday logic",
        skills: [
          { id: SkillId.make("claims"), name: "Tell a claim from a reason for it", prerequisites: [] },
          {
            id: SkillId.make("validity"),
            name: "Say when a conclusion follows",
            prerequisites: [SkillId.make("claims")]
          },
          { id: SkillId.make("converse"), name: "Catch a converse error", prerequisites: [SkillId.make("validity")] }
        ]
      }
    })
    const shared = yield* page.manage.publish_course({
      params: { courseId: LOGIC },
      payload: {
        visibility: "public",
        rightsConfirmed: true,
        description: "Three habits for reading an argument, with cases from the news.",
        summary: "The first version."
      }
    })
    const bobs = yield* pageOf(app, bob.email, now)
    yield* learnerOf(bob)
    yield* bobs.write.copy_course({ params: { courseId: shared.courseId }, payload: { eventId: yield* eventId } })
    yield* bobs.manage.show_on_course({ params: { courseId: shared.courseId }, payload: { name: "Bob" } })
    // Others on the Meno who chose to be shown, so its page has someone on it. They have no accounts.
    const catalogue = yield* CourseStore
    for (const [i, { learned, name, skill }] of SHOWN.entries()) {
      const learnerId = LearnerId.make(`lrn_shown_${i}`)
      yield* catalogue.showLearner({ courseId: MENO, learnerId, name, skillId: SkillId.make(skill), learned })
    }

    yield* sitting(MENO, daysAgo(1, 2), [
      { skill: "recollection", outcome: "partial", prompted: true, hints: 2, confidence: "low" },
      { skill: "doubling", outcome: "wrong", confidence: "high", misconceptions: ["confuses_side_with_area"] }
    ])

    // Today: Claude Code is teaching. One beat is answered, and the next waits for her.
    const [paradox, recollection] = ["paradox", "recollection"].map((id) =>
      menoBeats.find(({ skillId }) => skillId === SkillId.make(id))
    )
    yield* clock.runBehind(1_500_000)
    const { sessionId } = yield* store.startSession({ eventId: yield* eventId, courseId: MENO })
    if (paradox !== undefined) {
      const { beatId } = yield* stage.showBeat({
        eventId: yield* eventId,
        sessionId,
        ...(yield* decodeDraft(draftOf(paradox)))
      })
      yield* clock.runBehind(900_000)
      yield* stage.submitAnswer({
        eventId: yield* eventId,
        sessionId,
        beatId,
        text: AnswerText.make("You can half know a thing, enough to recognise it."),
        confidence: "medium"
      })
      yield* stage.readAnswer({ sessionId })
    }
    if (recollection !== undefined) {
      yield* clock.runBehind(300_000)
      yield* stage.showBeat({ eventId: yield* eventId, sessionId, ...(yield* decodeDraft(draftOf(recollection))) })
    }
    yield* clock.runBehind(0)
    return { token: laptop.token }
  })
