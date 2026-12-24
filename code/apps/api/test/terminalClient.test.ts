/** The terminal's own calls against this server, with the token a code gave it. */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { Effect, Exit, Layer, Option, Redacted, Stream } from "effect"
import { SecureRandom } from "effect/crypto"
import { HttpClient, HttpClientResponse } from "effect/http"
import { ApiClient } from "@tutor/core/client"
import { CourseId, EventId, Level, SessionHandle, SkillId } from "@tutor/domain"
import {
  BrowseCatalogue,
  CatalogueLive,
  CorrectGrade,
  LevelsLive,
  RaiseLevel,
  StartOwnCourse
} from "@tutor/client/courses"
import {
  GetAgents,
  GetCourse,
  GetDueReviews,
  GetHistory,
  GetSkillHistory,
  ListCourses,
  ReadsLive
} from "@tutor/client/reads"
import { Query, Renderer } from "effect/ui"
import { Auth, CredentialStore } from "../../tui/src/auth.ts"
import { KeptFiles, Server } from "../../tui/src/config.ts"
import { layerTutorHttp } from "../../tui/src/http.ts"
import { HostedTutor } from "../../tui/src/turn.ts"
import { agentOf, COURSE, ev } from "./support/agent.ts"
import { makeTestApp, ORIGIN } from "./support/harness.ts"

const app = makeTestApp({
  tutor: {
    turn: () =>
      Stream.fromIterable([
        { _tag: "TextDelta", text: "Good question." } as const,
        { _tag: "Done", finishReason: "stop", inputTokens: 1, outputTokens: 1 } as const
      ])
  }
})
afterAll(() => app.dispose())

const http = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request, url) =>
    Effect.promise(async () => {
      const body = request.body._tag === "Uint8Array" ? { body: new Uint8Array(request.body.body) } : {}
      const init = { method: request.method, headers: request.headers, ...body }
      return HttpClientResponse.fromWeb(request, await app.call(url.pathname + url.search, init))
    })
  )
)
/** These writes point at nothing on a screen. */
const noRefs = Renderer.Refs.of({ lookup: () => Effect.succeedNone })
const kept = Layer.mergeAll(http, Server.layerAt(ORIGIN), KeptFiles.layerMemory())
const auth = Auth.layer.pipe(Layer.provideMerge(CredentialStore.layer), Layer.provideMerge(kept))
const terminal = Layer.mergeAll(ReadsLive, GetHistory.layer, CatalogueLive, LevelsLive, HostedTutor.layer).pipe(
  Layer.provideMerge(Query.layer()),
  Layer.provideMerge(ApiClient.layer),
  Layer.provide(layerTutorHttp),
  Layer.provideMerge(auth),
  Layer.provideMerge(SecureRandom.layerWebCrypto)
)

const courseId = CourseId.make("logic")
const skillId = SkillId.make("truth-tables")
const agent = agentOf(app)
let token: string
let sessionId: SessionHandle
beforeAll(async () => {
  token = (await agent.personalToken("ada")).token
  await agent.tool(token, "create_course", { eventId: ev(1), ...COURSE })
  const started = await agent.tool(token, "start_session", { eventId: ev(2), courseId })
  sessionId = SessionHandle.make(started.structuredContent.sessionId)
  await agent.tool(token, "record_check", {
    eventId: ev(3),
    sessionId,
    skillId,
    kind: "practice",
    outcome: "correct",
    prompted: false,
    hintCount: 0,
    targetLevel: 1
  })
})

describe("the terminal against the API", () => {
  it("signs in with a code, reads and records, and leaves managing the account to the site", () =>
    Effect.gen(function* () {
      const signIn = yield* Auth
      const code = yield* signIn.requestCode
      const approved = yield* Effect.promise(() =>
        app.page(`/api/devices/${encodeURIComponent(code.user_code)}/approve`, { method: "POST" })
      )
      expect(approved.status).toBe(200)
      yield* signIn.waitForApproval({ ...code, interval: 0 })
      const mine = Option.getOrThrow(yield* signIn.token)

      const { open, read, write } = yield* ApiClient
      expect(yield* open.get_me()).toEqual({ email: "ada@example.com" })
      expect((yield* ListCourses.get({})).courses).toMatchObject([{ courseId, title: "Logic" }])
      expect(yield* GetCourse.get({ courseId })).toMatchObject({ skills: [{ skillId, level: 0 }] })
      expect(yield* GetDueReviews.get({})).toMatchObject({ dueNow: [] })
      expect((yield* GetAgents.get({})).agents).toContain("claude_code")
      const { checks } = yield* GetSkillHistory.get({ courseId, skillId })
      expect(checks).toMatchObject([{ outcome: "correct", voided: false }])
      const raise = yield* RaiseLevel
      expect(yield* raise({ courseId, skillId, expectedLevel: Level.make(0) })).toMatchObject({ _tag: "NotEarned" })

      expect(yield* read.get_stage({ params: { courseId } })).toMatchObject({ beats: [] })
      expect(yield* write.steer_session({ params: { sessionId }, payload: { signal: "harder" } })).toMatchObject({
        signal: "harder"
      })
      expect(yield* BrowseCatalogue.get({ query: "logic" })).toMatchObject({ courses: [] })
      expect(yield* open.list_sources({ params: { courseId } })).toMatchObject({ sources: [] })
      const start = yield* StartOwnCourse
      expect(yield* start({ goal: "Read Greek" })).toMatchObject({ courseId: expect.any(String) })

      const { turn } = yield* HostedTutor
      const heard = yield* Stream.runCollect(turn({ courseId, message: "What is truth?" }))
      expect(heard.map(({ _tag }) => _tag)).toEqual(["TextDelta", "Done"])

      const refused = Exit.fail(expect.objectContaining({ status: 403, reason: "ScopeMissing" }))
      const correct = yield* CorrectGrade
      const change = { courseId, skillId, checkId: EventId.make(ev(3)), outcome: "wrong", reason: "" } as const
      expect(yield* Effect.exit(correct(change))).toEqual(refused)
      expect(yield* Effect.exit(GetHistory.get({}))).toEqual(refused)
      expect((yield* Effect.promise(() => app.device(Redacted.value(mine), "/api/courses"))).status).toBe(200)
    }).pipe(Effect.scoped, Effect.provide(terminal), Effect.provideService(Renderer.Refs, noRefs), Effect.runPromise))
})
