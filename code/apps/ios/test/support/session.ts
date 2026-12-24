/** A session on a simulated iPhone, over a stage that really keeps its beats, with the test as the tutor. */
import { TestDevice } from "@effect/ui-native/testing"
import { ShowBeat } from "@tutor/core/capabilities/stage"
import { AnswerSubmitted, CourseStage, StageStore, SteerSession, SubmitAnswer } from "@tutor/core/ports/StageStore"
import { CourseId, SessionHandle, SkillId } from "@tutor/domain"
import { StageSteer } from "@tutor/domain/beat"
import { Effect, Layer, Schema } from "effect"
import { HttpClient, HttpClientError, HttpClientResponse } from "effect/http"
import { Locator, Play, TestHost } from "effect/ui/testing"
import { MemoryStage } from "../../../../packages/core/test/memoryStage.ts"
import { layerServices } from "../../src/main.ts"
import { SessionScreen } from "../../src/screens/SessionScreen.ts"
import { AudioLog } from "../../src/services/audio.ts"
import { HapticLog } from "../../src/services/haptics.ts"
import { Preferences, SecureStore } from "../../src/services/storage.ts"
import { fakeSockets, type FakeSocket, TOKEN } from "./phone.ts"

export const courseId = CourseId.make("geometry")
export const sessionId = SessionHandle.make("session-1")
export const eventId = (n: number) => `0196f1a4-0000-7000-8000-00000000000${n}`
const part = (id: string, text: string, over: Record<string, unknown> = {}) => ({ id, text, madeBy: "source", ...over })

/** Geometry, taught by Cursor, or by nobody but the hosted tutor. */
export const geometry = (activeAgent: string | null, level = 3, dueAt: string | null = null) => ({
  courseId: "geometry",
  title: "Geometry",
  version: 1,
  skills: [{ skillId: "area", name: "Area", prerequisites: [], level, dueAt, misconceptions: [] }],
  nextSkill: null,
  activeAgent
})

/** What a tutor sends with `show_beat`: an argument map that asks what breaks. */
export const shows = (n: number, title: string, over: Record<string, unknown> = {}) =>
  Schema.decodeUnknownSync(ShowBeat)({
    eventId: eventId(n),
    sessionId,
    skillId: "area",
    title,
    scene: {
      _tag: "ArgumentMap",
      label: "The doubled square",
      layout: "converging",
      premises: [
        part("p1", "Twice the side"),
        part("p2", "Four times the area", { madeBy: "tutor", why: "You drew four of them." })
      ],
      conclusion: part("c", "So the side isn't doubled")
    },
    captions: [{ text: "Look at the square." }],
    ask: { _tag: "Stage", says: { text: "What breaks?" } },
    citations: [{ label: "82e", title: "Meno 82e", passage: "And how much is four times four?" }],
    ...over
  })

export const choices = {
  _tag: "Choice",
  says: { text: "How did he know?" },
  choices: [
    { value: "taught", label: "He was taught it" },
    { value: "recalled", label: "He recalled it" }
  ]
}

export const guess = {
  under: "p1",
  lead: "I read your answer as",
  value: "half-knowing",
  readings: [
    { value: "half-knowing", words: "half knowing" },
    { value: "guessing", words: "a guess" }
  ]
}

/** The hosted tutor's reply as the API streams it. */
export const sse = (events: ReadonlyArray<Record<string, unknown> & { readonly _tag: string }>) =>
  events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("")

const json = <A, I>(schema: Schema.Codec<A, I>, value: A) => Response.json(Schema.encodeSync(schema)(value))
/** A write's body. The session it's for is in its path. */
const read = <A, I>(schema: Schema.Codec<A, I>, body: string | undefined) =>
  Schema.decodeUnknownEffect(schema)({ ...JSON.parse(body ?? "{}"), sessionId })

type Reply = Response | Effect.Effect<Response>

/** The API Worker for one course: its stage is the store's, and the test decides the rest. */
export const tutorApi = Effect.gen(function* () {
  const store = yield* StageStore
  const state = {
    course: geometry("cursor"),
    offline: false,
    closed: false,
    /** The course's session, as the stage names it. */
    session: sessionId,
    turn: sse([{ _tag: "TextDelta", text: "Good question." }, { _tag: "Done" }]) as string | ReadableStream<Uint8Array>,
    turns: [] as Array<string>,
    requests: [] as Array<{ readonly path: string; readonly method: string; readonly headers: Record<string, string> }>
  }
  const stage = Effect.map(Effect.orDie(store.courseStage({ courseId })), (now) =>
    // As the server does: a closed session shows no beats.
    json(CourseStage, state.closed ? { ...now, sessionId: null, beats: [] } : { ...now, sessionId: state.session })
  )
  const answer = (path: string, method: string, body: string | undefined): Reply => {
    switch (path) {
      case "/api/me":
        return Response.json({ email: "ada@example.com" })
      case "/api/reviews/due":
        return Response.json({ dueNow: [], dueLaterToday: [], nextDueAt: null })
      case "/api/courses/geometry":
        return Response.json(state.course)
      case "/api/courses/geometry/stage":
        return stage
      case "/api/sessions/session-1/answers":
        return Effect.map(Effect.orDie(Effect.flatMap(read(SubmitAnswer, body), store.submitAnswer)), (sent) =>
          json(AnswerSubmitted, sent)
        )
      case "/api/sessions/session-1/steer":
        return Effect.map(Effect.orDie(Effect.flatMap(read(SteerSession, body), store.steerSession)), (steer) =>
          json(StageSteer, steer)
        )
      case "/api/agent/turn":
        state.turns.push(body ?? "")
        return new Response(state.turn, { headers: { "content-type": "text/event-stream" } })
      default:
        return new Response(null, { status: 404 })
    }
  }
  const layer = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) =>
      Effect.suspend(() => {
        const body = request.body._tag === "Uint8Array" ? new TextDecoder().decode(request.body.body) : undefined
        state.requests.push({ path: url.pathname, method: request.method, headers: request.headers })
        if (state.offline) {
          return Effect.fail(
            new HttpClientError.HttpClientError({ reason: new HttpClientError.TransportError({ request }) })
          )
        }
        const reply = answer(url.pathname, request.method, body)
        return Effect.map(Effect.isEffect(reply) ? reply : Effect.succeed(reply), (response) =>
          HttpClientResponse.fromWeb(request, response)
        )
      })
    )
  )
  return { store, state, layer }
})

/** The session's store, with one open session of Geometry's area. */
export const stageStore = MemoryStage([{ sessionId, courseId, skills: [SkillId.make("area")] }])

/** Everything `index.ts` gives the app, over the fake API, with sockets the test opens and drops. */
export const onPhone = (http: Layer.Layer<HttpClient.HttpClient>, dialled?: (socket: FakeSocket) => void) => {
  const { layer: sockets, sockets: opened } = fakeSockets(dialled)
  const services = layerServices({
    http,
    vault: SecureStore.layerMemory({ bearer: TOKEN }),
    preferences: Preferences.layerMemory(),
    haptics: HapticLog.layer,
    sockets,
    audio: AudioLog.layer
  })
  const layer = Layer.mergeAll(services, HapticLog.layer, AudioLog.layer).pipe(
    Layer.provideMerge(Layer.merge(TestHost.layer(), TestDevice.layer("ios")))
  )
  return { layer, sockets: opened }
}

export const openSession = Play.make(SessionScreen, { courseId })

/** The same, from the review of Geometry's area on Today. */
export const openReview = Play.make(SessionScreen, { courseId, review: SkillId.make("area") })

/** Word from the server that the course or its stage moved. */
export const moved = { _tag: "ProjectionChanged", courseId: "geometry", seq: 2 }

/** A view by its accessibility label. */
export const named = (name: string) =>
  Locator.make(`view named ${JSON.stringify(name)}`, (root) =>
    Locator.elements(root).filter((node) => node.props?.["accessibilityLabel"] === name)
  )

/** Text anywhere in the screen that includes `words`. */
export const saying = (words: string) => Locator.text(words, { exact: false })
