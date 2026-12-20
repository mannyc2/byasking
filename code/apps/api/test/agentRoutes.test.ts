import { afterEach, describe, expect, it } from "@effect/vitest"
import { Deferred, Effect, Layer, Option, Schema, Stream } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { AgentStreamEvent, TutorAgent, type TurnRequest } from "@tutor/agent"
import { GlobalDatabase } from "../src/auth/d1Session.ts"
import { AgentRoutes } from "../src/http/agentRoutes.ts"
import { Learners, type User, WebAccounts } from "../src/services.ts"
import { ConfigTest, CryptoTest, directoryD1, ORIGIN } from "./support/harness.ts"
import { learnerObjects } from "./support/learners.ts"

const users: Record<string, User> = { ada: { id: "user_ada", email: "ada@example.com" } }
const decodeEvent = Schema.decodeUnknownSync(Schema.fromJsonString(AgentStreamEvent))

const reply: ReadonlyArray<AgentStreamEvent> = [
  { _tag: "TextDelta", text: "Hello" },
  { _tag: "ToolCall", id: "c1", name: "list_courses" },
  { _tag: "ToolResult", id: "c1", name: "list_courses", ok: true },
  { _tag: "TextDelta", text: ", Ada." },
  { _tag: "Done", finishReason: "stop", inputTokens: 20, outputTokens: 10 }
]

const disposers: Array<() => Promise<void>> = []
afterEach(async () => {
  await Promise.all(disposers.splice(0).map((dispose) => dispose()))
})

/** The route alone over fakes, with an agent that answers each turn with `answer`. */
const makeApp = (answer: (request: TurnRequest) => Stream.Stream<AgentStreamEvent>) => {
  const { d1 } = directoryD1()
  const learners = learnerObjects(() => {})
  const turns: Array<TurnRequest> = []
  const services = Layer.mergeAll(
    Layer.succeed(GlobalDatabase, d1),
    Layer.succeed(Learners, {
      object: ({ learnerId }) => learners.object(learnerId),
      live: () => Effect.succeed(HttpServerResponse.empty({ status: 404 }))
    }),
    Layer.succeed(WebAccounts, {
      currentUser: Effect.map(HttpServerRequest.HttpServerRequest, ({ headers }) =>
        Option.fromNullishOr(users[/test_session=(\w+)/.exec(headers.cookie ?? "")?.[1] ?? ""])
      ),
      sendMagicLink: () => Effect.void,
      routes: Effect.succeed(HttpServerResponse.text("auth"))
    }),
    Layer.succeed(TutorAgent, { turn: (request) => (turns.push(request), answer(request)) })
  ).pipe(Layer.provideMerge(CryptoTest), Layer.provideMerge(ConfigTest()))
  const web = HttpRouter.toWebHandler(AgentRoutes.pipe(HttpRouter.provideRequest(services), Layer.provide(services)), {
    disableLogger: true
  })
  disposers.push(web.dispose, async () => {
    await learners.dispose()
  })
  return { handler: web.handler, turns }
}

const sameSite = {
  origin: ORIGIN,
  "sec-fetch-site": "same-origin",
  "content-type": "application/json",
  cookie: "test_session=ada"
}
const post = (body: unknown, headers: Record<string, string> = sameSite) =>
  new Request(`${ORIGIN}/api/agent/turn`, { method: "POST", headers, body: JSON.stringify(body) })

/** The events in an SSE body, by name, each decoded. */
const eventsOf = (body: string) =>
  body
    .split("\n\n")
    .filter((block) => block.trim() !== "")
    .map((block) => {
      const field = (name: string) =>
        block
          .split("\n")
          .filter((line) => line.startsWith(`${name}:`))
          .map((line) => line.slice(name.length + 1).trimStart())
          .join("\n")
      const event = decodeEvent(field("data"))
      expect(field("event")).toBe(event._tag)
      return event
    })

describe("POST /api/agent/turn", () => {
  it("streams the turn as Server-Sent Events, uncached", async () => {
    const app = makeApp(() => Stream.fromIterable(reply))
    const response = await app.handler(post({ courseId: "logic", message: "Hi" }))
    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toContain("text/event-stream")
    expect(response.headers.get("cache-control")).toBe("no-store")
    expect(eventsOf(await response.text())).toEqual(reply)
    expect(app.turns).toHaveLength(1)
    expect(app.turns[0]).toMatchObject({ courseId: "logic", message: "Hi", sessionId: Option.none() })
    expect(app.turns[0]?.learnerId).toMatch(/\S/)
  })

  it("passes the open session on", async () => {
    const app = makeApp(() => Stream.fromIterable(reply))
    await (await app.handler(post({ courseId: "logic", sessionId: "s_1", message: "Hi" }))).text()
    expect(app.turns[0]?.sessionId).toEqual(Option.some("s_1"))
  })

  it("frames a failed turn as its last event", async () => {
    const failed: AgentStreamEvent = {
      _tag: "Failed",
      error: "BudgetExhausted",
      message: "This month's budget is used up."
    }
    const app = makeApp(() => Stream.make({ _tag: "TextDelta", text: "Hm" }, failed))
    const events = eventsOf(await (await app.handler(post({ courseId: "logic", message: "Hi" }))).text())
    expect(events.at(-1)).toEqual(failed)
  })

  it("ends a turn that breaks with a Failed event of its own", async () => {
    const app = makeApp(() =>
      Stream.concat(Stream.make({ _tag: "TextDelta", text: "Hm" }), Stream.die(new Error("boom")))
    )
    const events = eventsOf(await (await app.handler(post({ courseId: "logic", message: "Hi" }))).text())
    expect(events.map((event) => event._tag)).toEqual(["TextDelta", "Failed"])
    expect(JSON.stringify(events)).not.toContain("boom")
  })

  it("needs a signed-in learner", async () => {
    const app = makeApp(() => Stream.fromIterable(reply))
    const { cookie: _cookie, ...signedOut } = sameSite
    const response = await app.handler(post({ courseId: "logic", message: "Hi" }, signedOut))
    expect(response.status).toBe(401)
    expect(app.turns).toEqual([])
  })

  it("refuses a call from another site, or one that doesn't say where it came from", async () => {
    const app = makeApp(() => Stream.fromIterable(reply))
    const crossSite = { ...sameSite, origin: "https://evil.test", "sec-fetch-site": "cross-site" }
    const { origin: _origin, "sec-fetch-site": _site, ...unsaid } = sameSite
    for (const headers of [crossSite, unsaid]) {
      const response = await app.handler(post({ courseId: "logic", message: "Hi" }, headers))
      expect(response.status).toBe(403)
      expect(await response.json()).toMatchObject({ error: "cross_origin" })
    }
    expect(app.turns).toEqual([])
  })

  it("takes only a well-formed turn", async () => {
    const app = makeApp(() => Stream.fromIterable(reply))
    const bad = [
      { courseId: "logic" },
      { courseId: "logic", message: "  " },
      { courseId: "logic", message: "x".repeat(4001) },
      { message: "Hi" }
    ]
    for (const body of bad) expect((await app.handler(post(body))).status).toBe(422)
    expect(app.turns).toEqual([])
  })

  it("stops the turn when the page goes away", async () => {
    const stopped = Deferred.makeUnsafe<void>()
    const app = makeApp(() =>
      Stream.concat(Stream.make({ _tag: "TextDelta", text: "Thinking" }), Stream.never).pipe(
        Stream.ensuring(Deferred.succeed(stopped, undefined))
      )
    )
    const response = await app.handler(post({ courseId: "logic", message: "Hi" }))
    const reader = response.body!.getReader()
    const first = await reader.read()
    expect(new TextDecoder().decode(first.value)).toContain("Thinking")
    await reader.cancel()
    await Effect.runPromise(Deferred.await(stopped).pipe(Effect.timeout("2 seconds")))
  })
})
