import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { Effect, Layer, ManagedRuntime, Option, Redacted } from "effect"
import { Mac, SecureRandom } from "effect/crypto"
import { HttpRouter, HttpServer, HttpServerRequest, HttpServerResponse } from "effect/http"
import { Grader, type Principal } from "@tutor/core"
import { DiagramStore } from "@tutor/core/ports/DiagramStore"
import type { LearnerId } from "@tutor/domain"
import {
  accountClient,
  AlarmClock,
  AnalyticsKey,
  boardClient,
  learnerClient,
  LearnerObject,
  learnerServices,
  LiveHub,
  OutboxDispatcher,
  stageClient
} from "@tutor/learner-store"
import { LearnerDbMemory } from "@tutor/learner-store/db/memory"
import { diagramStoreFor, DiagramsRepo } from "@tutor/learner-store/repos/diagrams"
import { ReviewScheduler } from "@tutor/scheduler"
import { GlobalDatabase } from "../src/auth/d1Session.ts"
import { LearnerAccounts } from "../src/background/deleteAccount.ts"
import { WebAppLive } from "../src/config.ts"
import { ApiRoutes } from "../src/http/api.ts"
import { DiagramRoutes, LearnerDiagrams } from "../src/http/diagramRoutes.ts"
import { Stages } from "../src/http/stageRoutes.ts"
import { LearnerBoards, Learners, type User, WebAccounts } from "../src/services.ts"
import { ConfigTest, CryptoTest, directoryD1, ORIGIN } from "./support/harness.ts"

const AnalyticsTest = AnalyticsKey.layer(Redacted.make("analytics-test-key")).pipe(
  Layer.provide(Mac.layerWebCrypto),
  Layer.provide(SecureRandom.layerWebCrypto)
)

/** One learner's object and diagrams, awake over one in-memory database, as the Durable Object will hold them. */
const wake = (learnerId: LearnerId) =>
  ManagedRuntime.make(
    LearnerObject.layer(learnerId).pipe(
      Layer.provideMerge(learnerServices),
      Layer.provide([AnalyticsTest, ReviewScheduler.ladder, LearnerDbMemory]),
      Layer.provide(LiveHub.layer(Effect.succeed([]))),
      Layer.provide(Layer.succeed(AlarmClock, { set: () => Effect.void })),
      Layer.provide(Layer.succeed(OutboxDispatcher, { send: () => Effect.void })),
      Layer.orDie
    )
  )

const throughJson = (value: unknown) => JSON.parse(JSON.stringify(value))

const makeApp = () => {
  const awake = new Map<LearnerId, ReturnType<typeof wake>>()
  const runtimeOf = (learnerId: LearnerId) => {
    const runtime = awake.get(learnerId) ?? wake(learnerId)
    awake.set(learnerId, runtime)
    return runtime
  }
  const users: Record<string, User> = { ada: { id: "user_ada", email: "ada@example.com" } }

  const send = (learnerId: LearnerId) => (method: string, wire: unknown) =>
    Effect.promise(() =>
      runtimeOf(learnerId).runPromise(
        LearnerObject.use((learner) => learner.call(method, throughJson(wire))).pipe(Effect.map(throughJson))
      )
    )

  /** The learner's diagrams in their own object, failures and all. */
  const storeOf = (principal: Principal): DiagramStore["Service"] => {
    const inObject = <A, E>(use: (store: DiagramStore["Service"]) => Effect.Effect<A, E>) =>
      Effect.flatten(
        Effect.promise(() =>
          runtimeOf(principal.learnerId).runPromiseExit(
            DiagramsRepo.use((repo) => use(diagramStoreFor(repo, principal)))
          )
        )
      )
    return DiagramStore.of({
      show: (input) => inObject((store) => store.show(input)),
      patch: (input) => inObject((store) => store.patch(input)),
      recordAction: (input) => inObject((store) => store.recordAction(input)),
      get: (diagramId) => inObject((store) => store.get(diagramId)),
      listForCourse: (courseId, skillId) => inObject((store) => store.listForCourse(courseId, skillId))
    })
  }

  const Bindings = Layer.mergeAll(
    Layer.succeed(GlobalDatabase, directoryD1().d1),
    Layer.succeed(Learners, {
      object: ({ learnerId }) =>
        learnerClient((method, wire) =>
          Effect.promise(() =>
            runtimeOf(learnerId).runPromise(
              LearnerObject.use((learner) => learner.call(method, throughJson(wire))).pipe(Effect.map(throughJson))
            )
          )
        ),
      live: () => Effect.succeed(HttpServerResponse.empty({ status: 501 }))
    }),
    Layer.succeed(WebAccounts, {
      currentUser: Effect.map(HttpServerRequest.HttpServerRequest, ({ headers }) =>
        Option.fromNullishOr(users[/test_session=(\w+)/.exec(headers.cookie ?? "")?.[1] ?? ""])
      ),
      sendMagicLink: () => Effect.void,
      routes: Effect.succeed(HttpServerResponse.text("auth"))
    }),
    Layer.succeed(LearnerDiagrams, { of: storeOf }),
    // The typed API opens the caller's other ports over the same object.
    Layer.succeed(LearnerBoards, { object: ({ learnerId }) => boardClient(send(learnerId)) }),
    Layer.succeed(LearnerAccounts, { object: ({ learnerId }) => accountClient(send(learnerId)) }),
    Layer.succeed(Stages, { of: ({ learnerId }) => stageClient(boardClient(send(learnerId))) })
  ).pipe(Layer.provideMerge(ConfigTest()), Layer.provideMerge(CryptoTest))

  const Routes = Layer.mergeAll(ApiRoutes, DiagramRoutes).pipe(
    Layer.provide([HttpServer.layerServices, Grader.reported, WebAppLive])
  )
  const runtime = ManagedRuntime.make(Bindings)
  const app = runtime.runPromise(
    Effect.gen(function* () {
      const scope = yield* Effect.scope
      return yield* HttpRouter.toHttpEffect(Routes).pipe(Effect.provideService(Effect.scope as never, scope as never))
    }).pipe(Effect.scoped)
  )
  const call = async (path: string, init?: RequestInit): Promise<Response> => {
    const handler = await app
    const request = HttpServerRequest.fromWeb(new Request(new URL(path, ORIGIN), init))
    return runtime.runPromise(
      handler.pipe(
        Effect.provideService(HttpServerRequest.HttpServerRequest, request),
        Effect.map((response) => HttpServerResponse.toWeb(response)),
        Effect.scoped
      )
    )
  }
  const dispose = async () => {
    await runtime.dispose()
    await Promise.all(Array.from(awake.values(), (r) => r.dispose()))
  }
  return { call, dispose }
}

const { call, dispose } = makeApp()
afterAll(() => dispose())

const SIGNED_IN = { cookie: "test_session=ada" }
const OURS = { ...SIGNED_IN, origin: ORIGIN, "sec-fetch-site": "same-origin", "content-type": "application/json" }
const ev = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`

const get = async (path: string, headers: Record<string, string> = SIGNED_IN) => {
  const res = await call(path, { headers })
  return { status: res.status, json: (await res.json()) as any }
}
const send = async (method: string, path: string, body: unknown, headers: Record<string, string> = OURS) => {
  const res = await call(path, { method, headers, body: typeof body === "string" ? body : JSON.stringify(body) })
  return { status: res.status, json: (await res.json()) as any }
}

/** RFC 6902 on plain JSON with index paths, as a client applies a fix the check sent. */
const applyFix = (doc: any, ops: ReadonlyArray<{ op: string; path: string; value?: unknown }>) => {
  const copy = structuredClone(doc)
  for (const { op, path, value } of ops) {
    const keys = path.split("/").slice(1)
    const last = keys.pop()!
    const parent = keys.reduce((at, key) => at[key], copy)
    if (op !== "remove") parent[last] = value
    else if (Array.isArray(parent)) parent.splice(Number(last), 1)
    else delete parent[last]
  }
  return copy
}

const doubled = {
  title: "Truth",
  nodes: [
    { id: "p", label: "p is true" },
    { id: "p", label: "not p is false" }
  ],
  edges: []
}

describe("the diagram routes", () => {
  let sessionId = ""
  beforeAll(async () => {
    const course = {
      eventId: ev(1),
      courseId: "logic",
      title: "Logic",
      skills: [{ id: "tables", name: "Truth tables", prerequisites: [] }]
    }
    expect((await send("POST", "/api/courses", course)).status).toBe(200)
    const started = await send("POST", "/api/sessions/start", { eventId: ev(2), courseId: "logic" })
    expect(started.status).toBe(200)
    sessionId = started.json.sessionId
  })

  it("take a diagram from the guide through check, fix, show, read, patch and a board action", async () => {
    const ranked = await get("/api/diagrams/guide?need=the%20order%20of%20messages%20between%20two%20servers")
    expect(ranked.status).toBe(200)
    expect(ranked.json.types.map((t: any) => t.type)).toContain("sequence")
    const taught = await get("/api/diagrams/guide?type=flowchart")
    expect(taught.json.detail).toMatchObject({
      type: "flowchart",
      example: { mermaid: expect.stringContaining("flowchart") }
    })
    expect((await get("/api/diagrams/guide?type=nope")).status).toBe(400)

    const source = { _tag: "Model", type: "flowchart", model: doubled }
    const broken = await send("POST", "/api/diagrams/check", { source })
    expect(broken.status).toBe(200)
    expect(broken.json).toMatchObject({ ok: false, type: "flowchart" })
    const duplicate = broken.json.problems.find((p: any) => p.code === "duplicate-id")
    expect(duplicate.fix.length).toBeGreaterThan(0)
    const fixed = applyFix(doubled, duplicate.fix)
    const clean = await send("POST", "/api/diagrams/check", { source: { ...source, model: fixed } })
    expect(clean.json).toMatchObject({ ok: true, type: "flowchart" })

    const base = { sessionId, skillId: "tables" }
    const refused = await send("POST", "/api/courses/logic/diagrams", { ...base, eventId: ev(10), source })
    expect(refused.status).toBe(422)
    expect(refused.json).toMatchObject({ _tag: "DiagramRejected", message: expect.stringContaining("Fix:") })

    const shown = await send("POST", "/api/courses/logic/diagrams", {
      ...base,
      eventId: ev(11),
      source: { ...source, model: fixed }
    })
    expect(shown.status).toBe(201)
    const diagramId = `dgm_${ev(11)}`
    expect(shown.json).toMatchObject({ diagramId, revision: 1, type: "flowchart", title: "Truth" })

    const read = await get(`/api/diagrams/${diagramId}`)
    expect(read.status).toBe(200)
    expect(read.json).toMatchObject({ diagramId, revision: 1, svg: null, body: { version: 3, type: "flowchart" } })
    const drawn = await call(`/api/diagrams/${diagramId}?format=svg`, { headers: SIGNED_IN })
    expect(drawn.status).toBe(200)
    expect(drawn.headers.get("content-type")).toContain("image/svg+xml")
    expect(drawn.headers.get("content-security-policy")).toContain("default-src 'none'")
    expect(await drawn.text()).toMatch(/^<svg/)

    const rename = [{ op: "replace", path: "/nodes/p/label", value: "p holds" }]
    const patched = await send("PATCH", `/api/diagrams/${diagramId}`, {
      eventId: ev(12),
      sessionId,
      expectedRevision: 1,
      patch: rename
    })
    expect(patched.status).toBe(200)
    expect(patched.json).toMatchObject({ diagramId, revision: 2, undo: [{ op: "replace", value: "p is true" }] })
    const stale = await send("PATCH", `/api/diagrams/${diagramId}`, {
      eventId: ev(13),
      sessionId,
      expectedRevision: 1,
      patch: rename
    })
    expect(stale.status).toBe(409)
    expect(stale.json).toMatchObject({ _tag: "StaleDiagramRevision", expected: 1, current: 2 })

    const action = { kind: "select", part: "nodes/p", picked: ["nodes/p"] }
    const recorded = await send("POST", `/api/diagrams/${diagramId}/actions`, {
      eventId: ev(14),
      sessionId,
      revision: 2,
      action
    })
    expect(recorded.status).toBe(200)
    expect(recorded.json).toEqual({ eventId: ev(14), diagramId, revision: 2, picked: ["nodes/p"] })
    const nowhere = await send("POST", `/api/diagrams/${diagramId}/actions`, {
      eventId: ev(15),
      sessionId,
      revision: 2,
      action: { ...action, picked: ["nodes/zz"] }
    })
    expect(nowhere.status).toBe(422)

    const listed = await get("/api/courses/logic/diagrams")
    expect(listed.json.diagrams).toMatchObject([{ diagramId, revision: 2, type: "flowchart", title: "Truth" }])
    expect((await get("/api/courses/logic/diagrams?skillId=proofs")).json).toEqual({ diagrams: [] })
    expect((await get("/api/diagrams/dgm_none")).status).toBe(404)
  })

  it("refuse other sites, visitors who aren't signed in, and bodies that aren't JSON", async () => {
    const show = {
      eventId: ev(20),
      sessionId,
      skillId: "tables",
      source: { _tag: "Mermaid", text: "flowchart LR\n  a --> b" }
    }
    const elsewhere = await send("POST", "/api/courses/logic/diagrams", show, {
      ...OURS,
      origin: "https://evil.test",
      "sec-fetch-site": "cross-site"
    })
    expect(elsewhere).toMatchObject({ status: 403, json: { error: "cross_origin" } })
    const patch = { eventId: ev(21), sessionId, expectedRevision: 1, patch: [] }
    const silent = await send("PATCH", "/api/diagrams/dgm_none", patch, {
      ...SIGNED_IN,
      "content-type": "application/json"
    })
    expect(silent.status).toBe(403)
    const visitor = await send("POST", "/api/courses/logic/diagrams", show, { ...OURS, cookie: "" })
    expect(visitor).toMatchObject({ status: 401, json: { error: "signed_out" } })
    expect((await get("/api/diagrams/guide", {})).status).toBe(401)
    expect((await send("POST", "/api/diagrams/check", "{not json")).status).toBe(400)
    expect((await send("POST", "/api/courses/logic/diagrams", { ...show, eventId: "nope" })).status).toBe(400)
    expect((await send("POST", "/api/courses/geometry/diagrams", show)).status).toBe(404)
  })
})
