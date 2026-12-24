import { describe, expect, it } from "vitest"
import { Deferred, Effect, Option, Schema, Stream } from "effect"
import type { TurnRequest } from "@tutor/agent"
import { AgentStreamEvent } from "@tutor/core/hosted/events"
import { appForTest, ORIGIN, signedInAs } from "./support/harness.ts"

const decodeEvent = Schema.decodeUnknownSync(Schema.fromJsonString(AgentStreamEvent))

const reply: ReadonlyArray<AgentStreamEvent> = [
  { _tag: "TextDelta", text: "Hello" },
  { _tag: "ToolCall", id: "c1", name: "list_courses" },
  { _tag: "ToolResult", id: "c1", name: "list_courses", ok: true },
  { _tag: "TextDelta", text: ", Ada." },
  { _tag: "Done", finishReason: "stop", inputTokens: 20, outputTokens: 10 }
]

/** The app with a tutor that answers each turn with `answer`. */
const makeApp = (answer: (request: TurnRequest) => Stream.Stream<AgentStreamEvent>) => {
  const turns: Array<TurnRequest> = []
  const app = appForTest({ tutor: { turn: (request) => (turns.push(request), answer(request)) } })
  const send = (body: unknown, headers: Record<string, string> = sameSite) =>
    app.call("/api/agent/turn", { method: "POST", headers, body: JSON.stringify(body) })
  return { send, turns }
}

const sameSite = {
  origin: ORIGIN,
  "sec-fetch-site": "same-origin",
  "content-type": "application/json",
  cookie: signedInAs("ada")
}

/** The events in an SSE body, each decoded. */
const eventsOf = (body: string) =>
  body
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => decodeEvent(line.slice(5).trimStart()))

describe("POST /api/agent/turn", () => {
  it("streams the turn as Server-Sent Events, uncached", async () => {
    const app = makeApp(() => Stream.fromIterable(reply))
    const response = await app.send({ courseId: "logic", message: "Hi" })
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
    await (await app.send({ courseId: "logic", sessionId: "s_1", message: "Hi" })).text()
    expect(app.turns[0]?.sessionId).toEqual(Option.some("s_1"))
  })

  it("frames a failed turn as its last event", async () => {
    const failed: AgentStreamEvent = {
      _tag: "Failed",
      error: "BudgetExhausted",
      message: "This month's budget is used up."
    }
    const app = makeApp(() => Stream.make({ _tag: "TextDelta", text: "Hm" }, failed))
    const events = eventsOf(await (await app.send({ courseId: "logic", message: "Hi" })).text())
    expect(events.at(-1)).toEqual(failed)
  })

  it("ends a turn that breaks with a Failed event of its own", async () => {
    const app = makeApp(() =>
      Stream.concat(Stream.make({ _tag: "TextDelta", text: "Hm" }), Stream.die(new Error("boom")))
    )
    const events = eventsOf(await (await app.send({ courseId: "logic", message: "Hi" })).text())
    expect(events.map((event) => event._tag)).toEqual(["TextDelta", "Failed"])
    expect(JSON.stringify(events)).not.toContain("boom")
  })

  it("needs a signed-in learner", async () => {
    const app = makeApp(() => Stream.fromIterable(reply))
    const { cookie: _cookie, ...signedOut } = sameSite
    const response = await app.send({ courseId: "logic", message: "Hi" }, signedOut)
    expect(response.status).toBe(401)
    expect(app.turns).toEqual([])
  })

  it("refuses a call from another site, or one that doesn't say where it came from", async () => {
    const app = makeApp(() => Stream.fromIterable(reply))
    const crossSite = { ...sameSite, origin: "https://evil.test", "sec-fetch-site": "cross-site" }
    const { origin: _origin, "sec-fetch-site": _site, ...unsaid } = sameSite
    for (const headers of [crossSite, unsaid]) {
      const response = await app.send({ courseId: "logic", message: "Hi" }, headers)
      expect(response.status).toBe(403)
      expect(await response.json()).toMatchObject({ _tag: "CrossOrigin" })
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
    for (const body of bad) expect((await app.send(body)).status).toBe(422)
    expect(app.turns).toEqual([])
  })

  it("stops the turn when the page goes away", async () => {
    const stopped = Deferred.makeUnsafe<void>()
    const app = makeApp(() =>
      Stream.concat(Stream.make({ _tag: "TextDelta", text: "Thinking" }), Stream.never).pipe(
        Stream.ensuring(Deferred.succeed(stopped, undefined))
      )
    )
    const response = await app.send({ courseId: "logic", message: "Hi" })
    const reader = response.body!.getReader()
    const first = await reader.read()
    expect(new TextDecoder().decode(first.value)).toContain("Thinking")
    await reader.cancel()
    await Effect.runPromise(Deferred.await(stopped).pipe(Effect.timeout("2 seconds")))
  })
})
