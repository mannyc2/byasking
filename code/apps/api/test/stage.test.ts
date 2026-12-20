import { runInNewContext } from "node:vm"
import { afterAll, beforeAll, describe, expect, it } from "@effect/vitest"
import { Effect, Layer, ManagedRuntime, Redacted } from "effect"
import { McpProtocol, McpServer } from "effect/ai"
import { HttpRouter, HttpServer, HttpServerRequest, HttpServerResponse } from "effect/http"
import { routeHttpApi, serveHttpApi, toHttpApi, toToolkit } from "@tutor/capability"
import {
  apiContracts,
  Capabilities,
  DecodeErrors,
  gateVisibility,
  Grader,
  RequireScope,
  SERVER_INFO,
  SurfaceMiddleware,
  TutorRegistrations
} from "@tutor/core"
import {
  STAGE_APP_URI,
  StageCapabilities,
  stageHttpContracts,
  stageToolContracts
} from "@tutor/core/capabilities/stage"
import { StageStore } from "@tutor/core/ports/StageStore"
import type { LearnerId } from "@tutor/domain"
import {
  AlarmClock,
  AnalyticsKey,
  learnerClient,
  LearnerObject,
  learnerServices,
  LiveHub,
  type LiveSocket,
  OutboxDispatcher
} from "@tutor/learner-store"
import { LearnerDbMemory } from "@tutor/learner-store/db/memory"
import { BeatsRepo, LearnerSql, StageStoreSqlite } from "@tutor/learner-store/repos/beats"
import { ReviewScheduler } from "@tutor/scheduler"
import { McpAuthMiddleware, WebAuthMiddleware } from "../src/auth/middleware.ts"
import { WebAppLive } from "../src/config.ts"
import { StageMiddleware, StageRoutes, Stages } from "../src/http/stageRoutes.ts"
import { APP_MIME_TYPE, embeddedJson, sessionApp, SessionApp } from "../src/mcp/app.ts"
import { InteractionMiddleware } from "../src/mcp/clientInteraction.ts"
import { Learners } from "../src/services.ts"
import { agentOf, COURSE, ev } from "./support/agent.ts"
import { CryptoTest, makeTestApp, ORIGIN } from "./support/harness.ts"

const throughJson = (value: unknown) => JSON.parse(JSON.stringify(value))

/** One learner's object as it will run: their data, and their stage, over one database, with a page open on it. */
const wake = (learnerId: LearnerId, heard: Array<any>) => {
  const socket: LiveSocket = {
    send: (data) => Effect.sync(() => void heard.push(JSON.parse(data))),
    deserializeAttachment: <T>() => ({ learnerId, tokenId: "tok_page", courseId: "logic" }) as T
  }
  return ManagedRuntime.make(
    Layer.mergeAll(
      LearnerObject.layer(learnerId).pipe(Layer.provide(learnerServices)),
      StageStoreSqlite.pipe(Layer.provide(BeatsRepo.layer), Layer.provide(LearnerSql))
    ).pipe(
      Layer.provide([
        AnalyticsKey.layer(Redacted.make("analytics-test-key")),
        ReviewScheduler.ladder,
        LearnerDbMemory,
        LiveHub.layer(Effect.succeed([socket])),
        Layer.succeed(AlarmClock, { set: () => Effect.void }),
        Layer.succeed(OutboxDispatcher, { send: () => Effect.void })
      ]),
      Layer.provide(CryptoTest),
      Layer.orDie
    )
  )
}

const tools = toToolkit(stageToolContracts)

/** The MCP server with the stage's tools and app beside the others, behind the real token check. */
const Mcp = McpServer.layerHttpRequestScoped({
  ...SERVER_INFO,
  path: "/mcp",
  protocols: [McpProtocol.v2026_07_28],
  registrations: Layer.mergeAll(
    TutorRegistrations.pipe(Layer.provide(InteractionMiddleware.layer)),
    McpServer.toolkit(tools.toolkit).pipe(
      Layer.provide(gateVisibility(stageToolContracts).combine(SurfaceMiddleware).layer),
      Layer.provide(tools.layer),
      Layer.provide(StageCapabilities)
    ),
    SessionApp
  )
}).pipe(Layer.provide(StageMiddleware.combine(McpAuthMiddleware).layer), Layer.orDie)

/** The typed API with the stage's contracts in it, as it is once they join `apiContracts`. */
const contracts = {
  ...apiContracts,
  read: [...apiContracts.read, ...stageHttpContracts.read],
  write: [...apiContracts.write, ...stageHttpContracts.write]
} as const
const Api = toHttpApi(contracts, { decodeErrors: DecodeErrors, authorize: RequireScope })
const Contracts = routeHttpApi(Api).pipe(
  Layer.provide(
    serveHttpApi(Api, contracts).pipe(Layer.provideMerge(Layer.mergeAll(DecodeErrors.layer, RequireScope.layer)))
  ),
  Layer.provide([Capabilities, StageCapabilities]),
  Layer.provide(StageMiddleware.combine(WebAuthMiddleware).layer)
)

const stageApp = async ({ withContracts = false } = {}) => {
  const base = makeTestApp()
  const heard = { ada: [] as Array<any>, bob: [] as Array<any> }
  const rooms = new Map(
    await Promise.all(
      (["ada", "bob"] as const).map(async (user) => {
        const { learnerId } = await base.learnerFor(user)
        const runtime = wake(learnerId, heard[user])
        const context = await runtime.context()
        const object = learnerClient((method, wire) =>
          LearnerObject.use((learner) => learner.call(method, throughJson(wire))).pipe(
            Effect.map(throughJson),
            Effect.provideContext(context)
          )
        )
        const stage = await runtime.runPromise(StageStore)
        return [learnerId, { object, runtime, stage }] as const
      })
    )
  )
  const roomOf = (learnerId: LearnerId) => rooms.get(learnerId)!
  const Routes = Layer.mergeAll(StageRoutes, Mcp, withContracts ? Contracts : Layer.empty).pipe(
    Layer.provide([HttpServer.layerServices, Grader.reported, WebAppLive]),
    Layer.provide([
      Layer.succeed(Stages, { of: ({ learnerId }) => roomOf(learnerId).stage }),
      Layer.succeed(Learners, {
        object: ({ learnerId }) => roomOf(learnerId).object,
        live: () => Effect.succeed(HttpServerResponse.text("forwarded"))
      })
    ])
  )
  const handler = await base.runtime.runPromise(
    Effect.gen(function* () {
      const scope = yield* Effect.scope
      return yield* HttpRouter.toHttpEffect(Routes).pipe(Effect.provideService(Effect.scope as never, scope as never))
    }).pipe(Effect.scoped)
  )
  const call = (path: string, init?: RequestInit): Promise<Response> =>
    base.runtime.runPromise(
      handler.pipe(
        Effect.provideService(
          HttpServerRequest.HttpServerRequest,
          HttpServerRequest.fromWeb(new Request(new URL(path, ORIGIN), init))
        ),
        Effect.map((response) => HttpServerResponse.toWeb(response)),
        Effect.scoped
      )
    )
  /** A call from the learner's own page, the way a browser sends one. */
  const page = async (
    path: string,
    init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}
  ) => {
    const res = await call(path, {
      method: init.method ?? "GET",
      headers: {
        cookie: "test_session=ada",
        origin: ORIGIN,
        "sec-fetch-site": "same-origin",
        "content-type": "application/json",
        ...init.headers
      },
      ...(init.body === undefined
        ? {}
        : { body: typeof init.body === "string" ? init.body : JSON.stringify(init.body) })
    })
    const text = await res.text()
    return { status: res.status, headers: res.headers, json: text === "" ? undefined : JSON.parse(text) }
  }
  const agent = agentOf({ ...base, call, objectOf: (learnerId) => roomOf(learnerId).object })
  const dispose = async () => {
    await Promise.all(Array.from(rooms.values(), ({ runtime }) => runtime.dispose()))
    await base.dispose()
  }
  return { agent, call, dispose, heard, page }
}

const beat = (sessionId: string, n: number, over: Record<string, unknown> = {}) => ({
  eventId: ev(n),
  sessionId,
  skillId: "truth-tables",
  title: "Two premises",
  scene: {
    _tag: "ArgumentMap",
    label: "Meno's argument",
    layout: "converging",
    premises: [
      { id: "p1", text: "You know it", madeBy: "source" },
      { id: "p2", text: "Or you don't", madeBy: "source" }
    ],
    conclusion: { id: "c", text: "You can't look for it", madeBy: "source" }
  },
  captions: [{ text: "Meno gives two cases." }],
  ask: { _tag: "Stage", says: { text: "Which would you give up?" } },
  ...over
})

describe("a lesson across an agent and the learner's page", () => {
  let app: Awaited<ReturnType<typeof stageApp>>
  let token: string
  let sessionId: string
  beforeAll(async () => {
    app = await stageApp()
    token = (await app.agent.personalToken("ada")).token
    await app.agent.tool(token, "create_course", { eventId: ev(1), ...COURSE })
    sessionId = (await app.agent.tool(token, "start_session", { eventId: ev(2), courseId: "logic" })).structuredContent
      .sessionId
  })
  afterAll(() => app.dispose())

  it("goes from show_beat to the stage, the learner's answer, and read_answer", async () => {
    const { agent, heard, page } = app
    expect((await page("/api/sessions/logic/stage")).json).toEqual({
      courseId: "logic",
      sessionId,
      beats: [],
      ownNodes: [],
      pendingAnswer: null,
      steer: null
    })

    const shown = await agent.tool(token, "show_beat", beat(sessionId, 10))
    const { beatId } = shown.structuredContent
    expect(shown.structuredContent).toMatchObject({ seq: 1, url: `${ORIGIN}/session/logic` })
    expect(heard.ada).toContainEqual({ _tag: "DiagramChanged", diagramId: beatId, courseId: "logic", revision: 1 })

    const stage = await page("/api/sessions/logic/stage")
    expect(stage.headers.get("cache-control")).toBe("no-store")
    expect(stage.json.beats).toMatchObject([{ beatId, seq: 1, scene: { _tag: "ArgumentMap" } }])

    const sent = await page("/api/sessions/logic/answers", {
      method: "POST",
      body: { eventId: ev(11), sessionId, beatId, pickedNodeId: "p2", text: "You can half know it", confidence: "high" }
    })
    expect(sent.status).toBe(200)
    expect(sent.json).toMatchObject({ answer: { pickedNodeId: "p2" }, ownNode: { under: "p2" } })
    const steered = await page("/api/sessions/logic/steer", { method: "POST", body: { signal: "harder" } })
    expect(steered.json).toMatchObject({ sessionId, beatId, signal: "harder" })

    const read = await agent.tool(token, "read_answer", { sessionId })
    expect(read.structuredContent).toMatchObject({
      answered: true,
      answer: { text: "You can half know it", confidence: "high" },
      steer: { signal: "harder" }
    })
    expect(read.content[0].text).toContain(`wrote "You can half know it"`)
    expect((await page("/api/sessions/logic/stage")).json).toMatchObject({
      pendingAnswer: { pickedNodeId: "p2" },
      steer: { signal: "harder" },
      ownNodes: [{ nodeId: sent.json.ownNode.nodeId }]
    })
  })

  it("marks the beat over HTTP as update_stage does over MCP", async () => {
    const { agent, page } = app
    const beatId = `beat_${ev(10)}`
    const patched = await page(`/api/sessions/${sessionId}/beats/${beatId}`, {
      method: "PATCH",
      body: { eventId: ev(20), signals: [{ part: "p2", signal: { state: "conflict" } }] }
    })
    expect(patched.status).toBe(200)
    expect(patched.json.beat).toMatchObject({ revision: 2, marks: [{ part: "p2", signal: { state: "conflict" } }] })
    const updated = await agent.tool(token, "update_stage", { eventId: ev(21), sessionId, beatId, focus: "c" })
    expect(updated.structuredContent.beat).toMatchObject({ revision: 3, focus: "c" })
    expect(app.heard.ada.at(-1)).toMatchObject({ diagramId: beatId, revision: 3 })
    const nowhere = await page(`/api/sessions/${sessionId}/beats/${beatId}`, {
      method: "PATCH",
      body: { eventId: ev(22), focus: "z" }
    })
    expect(nowhere).toMatchObject({ status: 404, json: { error: "UnknownNode" } })
  })

  it("takes back one of the learner's own nodes, and nothing else", async () => {
    const { page } = app
    const own = `own_${ev(11)}`
    const remove = (id: string) => page(`/api/sessions/logic/own-nodes/${id}`, { method: "DELETE" })
    expect(await remove("p1")).toMatchObject({ status: 404, json: { error: "UnknownNode" } })
    expect(await remove(own)).toMatchObject({ status: 200, json: { nodeId: own } })
    expect(await remove(own)).toMatchObject({ status: 404 })
    expect((await page("/api/sessions/logic/stage")).json.ownNodes).toEqual([])
  })

  it("keeps each learner's stage from the others", async () => {
    const { agent, heard, page } = app
    const bob = { headers: { cookie: "test_session=bob" } }
    expect((await page("/api/sessions/logic/stage", bob)).json).toMatchObject({ sessionId: null, beats: [] })
    const answer = { eventId: ev(30), sessionId, beatId: `beat_${ev(10)}`, text: "Mine now" }
    expect(await page("/api/sessions/logic/answers", { method: "POST", body: answer, ...bob })).toMatchObject({
      status: 409,
      json: { error: "SessionClosed" }
    })
    const { token: bobs } = await agent.personalToken("bob")
    expect((await agent.tool(bobs, "read_answer", { sessionId })).isError).toBe(true)
    expect(heard.bob).toEqual([])
  })

  it.each([
    ["no one signed in", { cookie: "" }, 401, "signed_out"],
    ["another site", { origin: "https://evil.example", "sec-fetch-site": "cross-site" }, 403, "cross_origin"],
    ["a sibling subdomain", { origin: "https://x.tutor.test", "sec-fetch-site": "same-site" }, 403, "cross_origin"]
  ])("refuses a call from %s", async (_, headers, status, error) => {
    const { page } = app
    const body = { eventId: ev(40), sessionId, beatId: `beat_${ev(10)}`, text: "Hi" }
    const calls = [
      page("/api/sessions/logic/answers", { method: "POST", body, headers }),
      page("/api/sessions/logic/steer", { method: "POST", body: { signal: "easier" }, headers }),
      page(`/api/sessions/logic/own-nodes/own_${ev(11)}`, { method: "DELETE", headers }),
      page(`/api/sessions/${sessionId}/beats/${body.beatId}`, {
        method: "PATCH",
        body: { eventId: ev(41), focus: "c" },
        headers
      }),
      page("/api/sessions/logic/stage", { headers })
    ]
    for (const refused of await Promise.all(calls)) expect(refused).toMatchObject({ status, json: { error } })
    expect((await page("/api/sessions/logic/stage")).json.steer.signal).toBe("harder")
  })

  it.each([
    ["HTML in an answer", "answers", { text: "<img src=x onerror=alert(1)>" }, 422],
    ["a link in an answer", "answers", { text: "see https://evil.example/x" }, 422],
    ["an empty answer", "answers", {}, 422],
    ["a part that isn't there", "answers", { pickedNodeId: "z" }, 404],
    ["a way to steer there isn't", "steer", { signal: "louder" }, 422],
    ["a body that isn't JSON", "answers", "{", 400]
  ])("refuses %s, and says what to do", async (_, path, content, status) => {
    const body =
      typeof content === "string" ? content : { eventId: ev(50), sessionId, beatId: `beat_${ev(10)}`, ...content }
    const refused = await app.page(`/api/sessions/logic/${path}`, { method: "POST", body })
    expect(refused.status).toBe(status)
    expect(refused.json.message).toMatch(/Fix: /)
  })

  it("refuses a beat with HTML in it, whoever sends it", async () => {
    const { agent, page } = app
    const before = (await page("/api/sessions/logic/stage")).json.beats.length
    for (const over of [
      { captions: [{ text: "Hi <script>alert(1)</script>" }] },
      { title: "<b>Bold</b>" },
      { scene: { _tag: "Html", html: "<b>hi</b>" } }
    ]) {
      const { json } = await agent.rpc(token, "tools/call", { name: "show_beat", arguments: beat(sessionId, 60, over) })
      expect(json.error !== undefined || json.result.isError === true).toBe(true)
    }
    expect((await page("/api/sessions/logic/stage")).json.beats.length).toBe(before)
  })

  it("has nothing below the answers path", async () => {
    const below = await app.page("/api/sessions/logic/answers/more", { method: "POST", body: {} })
    expect(below.status).toBe(404)
  })

  it("serves the app show_beat names, the same for everyone", async () => {
    const { agent } = app
    const listed = await agent.rpc(token, "tools/list")
    const tool = listed.json.result.tools.find(({ name }: { name: string }) => name === "show_beat")
    expect(tool._meta.ui.resourceUri).toBe(STAGE_APP_URI)
    const { json } = await agent.rpc(token, "resources/read", { uri: STAGE_APP_URI }, { "mcp-name": STAGE_APP_URI })
    const [content] = json.result.contents
    expect(content).toMatchObject({
      uri: STAGE_APP_URI,
      mimeType: APP_MIME_TYPE,
      _meta: { ui: { csp: { connectDomains: [], resourceDomains: [] } } }
    })
    expect(content.text).toBe(sessionApp(ORIGIN))
  })
})

describe("the stage's contracts beside its routes", () => {
  it("answer on the paths they share, either way round", async () => {
    const app = await stageApp({ withContracts: true })
    const { agent, page } = app
    const { token } = await agent.personalToken("ada")
    await agent.tool(token, "create_course", { eventId: ev(1), ...COURSE })
    const started = await page("/api/sessions/start", { method: "POST", body: { eventId: ev(2), courseId: "logic" } })
    const { sessionId } = started.json
    const shown = await page(`/api/sessions/${sessionId}/beats`, { method: "POST", body: beat(sessionId, 10) })
    expect(shown).toMatchObject({ status: 200, json: { seq: 1 } })
    const { beatId } = shown.json
    const answer = { eventId: ev(11), sessionId, beatId, text: "Neither" }
    const sent = await page("/api/sessions/logic/answers", { method: "POST", body: answer })
    expect(sent).toMatchObject({ status: 200, json: { answer: { text: "Neither" } } })
    expect((await page(`/api/sessions/${sessionId}/answers/latest`)).json).toMatchObject({ answered: true, beatId })
    expect((await page(`/api/sessions/${sessionId}/beats`)).json.beats).toMatchObject([{ beatId }])
    expect((await page("/api/sessions/logic/stage")).json).toMatchObject({ pendingAnswer: { text: "Neither" } })
    await app.dispose()
  })
})

describe("the app's card", () => {
  const html = sessionApp(ORIGIN)
  const script = /<script>([\s\S]*)<\/script>/.exec(html)![1]!
  const setup = /id="setup">([^<]*)</.exec(html)![1]!

  /** Runs the card's own script over just enough of a page, with a host that answers it. */
  const open = (hostCapabilities: Record<string, unknown> = {}) => {
    const element = (text = "") => ({ textContent: text, hidden: false, href: "", on: {} as Record<string, any> })
    const elements: Record<string, ReturnType<typeof element>> = {
      setup: element(setup),
      title: element("On the stage"),
      captions: element(),
      question: element(),
      open: element()
    }
    const withEvents = Object.fromEntries(
      Object.entries(elements).map(([id, el]) => [
        id,
        Object.assign(el, { addEventListener: (name: string, run: unknown) => void (el.on[name] = run) })
      ])
    )
    const sent: Array<any> = []
    const parent = { postMessage: (message: unknown) => void sent.push(throughJson(message)) }
    let listen: (event: unknown) => void = () => {}
    runInNewContext(script, {
      document: { getElementById: (id: string) => withEvents[id], documentElement: { offsetHeight: 120 } },
      parent,
      URL,
      addEventListener: (_: string, run: typeof listen) => void (listen = run)
    })
    const tell = (data: unknown, source: unknown = parent) => listen({ data, source })
    tell({ jsonrpc: "2.0", id: 1, result: { hostCapabilities } })
    const result = (structuredContent: unknown, source?: unknown) =>
      tell({ jsonrpc: "2.0", method: "ui/notifications/tool-result", params: { structuredContent } }, source)
    const click = () => {
      const event = { prevented: false, preventDefault: () => void (event.prevented = true) }
      elements["open"]!.on["click"](event)
      return event.prevented
    }
    return { click, elements, result, sent }
  }
  const shown = {
    title: "Two premises",
    captions: ["Meno gives two cases.", "Both end badly."],
    question: "Which would you give up?",
    url: `${ORIGIN}/session/logic`
  }

  it("says hello to the host, then shows the beat and where to answer it", () => {
    const { elements, result, sent } = open()
    expect(sent.map(({ method }) => method)).toEqual([
      "ui/initialize",
      "ui/notifications/initialized",
      "ui/notifications/size-changed"
    ])
    result(shown)
    expect(elements["title"]!.textContent).toBe("Two premises")
    expect(elements["captions"]!.textContent).toBe("Meno gives two cases. Both end badly.")
    expect(elements["question"]).toMatchObject({ textContent: "Which would you give up?", hidden: false })
    expect(elements["open"]!.href).toBe(`${ORIGIN}/session/logic`)
    result({ ...shown, question: null })
    expect(elements["question"]!.hidden).toBe(true)
  })

  it("opens the page through a host that can, and by itself otherwise", () => {
    const plain = open()
    plain.result(shown)
    expect(plain.click()).toBe(false)
    const hosted = open({ openLinks: {} })
    hosted.result(shown)
    expect(hosted.click()).toBe(true)
    expect(hosted.sent.at(-1)).toMatchObject({ method: "ui/open-link", params: { url: `${ORIGIN}/session/logic` } })
  })

  it("links nowhere but our own site, and listens to nobody but the host", () => {
    const { elements, result } = open()
    for (const url of ["javascript:alert(1)", "https://evil.example/session/logic", "not a url", 7]) {
      result({ ...shown, url })
      expect(elements["open"]!.href).toBe(ORIGIN)
    }
    result({ ...shown, title: "From elsewhere" }, {})
    expect(elements["title"]!.textContent).toBe("Two premises")
  })

  it("never turns what it's given into markup", () => {
    for (const unsafe of ["innerHTML", "outerHTML", "insertAdjacentHTML", "document.write", "eval("]) {
      expect(html).not.toContain(unsafe)
    }
    expect(html).toContain("default-src 'none'")
    const tricky = `</script><script>alert("&")</script><!--`
    expect(embeddedJson(tricky)).not.toMatch(/[<>&]/)
    expect(JSON.parse(embeddedJson(tricky))).toBe(tricky)
  })
})
