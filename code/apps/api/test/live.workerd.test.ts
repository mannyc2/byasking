/**
 * The live socket in workerd, the runtime Cloudflare runs: the real /api/live handler forwards the upgrade to a
 * learner object holding the engine on Durable Object SQLite, which accepts the socket as hibernatable and sends
 * the course's view each time the store moves. The page side is the web app's own feed code.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { Effect, Exit, Fiber, Stream } from "effect"
import * as Socket from "effect/socket/Socket"
import { liveChanges } from "../../web/src/session/SessionFeed.ts"
import { type Running, startWorkerd } from "./workerd/harness.ts"

const LEARNER = "lrn_live"
const agent = { learnerId: LEARNER, tokenId: "tok_cc", client: "personal", agent: "claude_code", scopes: ["tutor:write"], timeZone: "UTC" }
const web = { learnerId: LEARNER, tokenId: `web:${LEARNER}`, client: "web", agent: "web", scopes: ["tutor:read", "tutor:write"], timeZone: "UTC" }

/** A change the page shows: the agent records a check in the open session. */
const recordCheck = () =>
  call(agent, "record_check", {
    eventId: crypto.randomUUID(), sessionId, skillId: "meno", kind: "practice", outcome: "correct", prompted: false,
    hintCount: 0, targetLevel: 1, question: "Which premise would you question?", answerSummary: "The first one"
  })

let w: Running
let sessionId: string

const call = async (principal: object, tool: string, input: object): Promise<any> => {
  const res = await fetch(`${w.http}/test/call`, { method: "POST", body: JSON.stringify({ learnerId: LEARNER, principal, tool, input }) })
  const wire = (await res.json()) as { _tag: string; value?: unknown; error?: unknown }
  if (wire._tag !== "Success") throw new Error(`${tool} failed: ${JSON.stringify(wire.error)}`)
  return wire.value
}

/** A page's socket, with the messages it got so far and a way to wait for the next one. */
const openPage = async (path: string) => {
  const socket = new WebSocket(`${w.ws}${path}`)
  const got: Array<any> = []
  const waiting: Array<(m: any) => void> = []
  socket.addEventListener("message", (e) => {
    const m = JSON.parse(String(e.data))
    const next = waiting.shift()
    next ? next(m) : got.push(m)
  })
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true })
    socket.addEventListener("error", () => reject(new Error("refused")), { once: true })
  })
  return {
    socket,
    next: (): Promise<any> =>
      got.length > 0
        ? Promise.resolve(got.shift())
        : new Promise((resolve, reject) => {
          waiting.push(resolve)
          setTimeout(() => reject(new Error("no message within 3 s")), 3000)
        }),
    quiet: async (ms = 300) => {
      await new Promise((r) => setTimeout(r, ms))
      return got.length === 0
    },
    close: () => new Promise<void>((resolve) => {
      socket.addEventListener("close", () => resolve(), { once: true })
      socket.close(1000, "page closed")
    })
  }
}

const socketsOpen = async () => (await (await fetch(`${w.http}/test/sockets?learner=${LEARNER}`)).json()) as number

beforeAll(async () => {
  w = await startWorkerd()
  await call(agent, "create_course", {
    eventId: crypto.randomUUID(),
    courseId: "meno",
    title: "Meno's paradox",
    skills: [{ id: "meno", name: "Meno's paradox", prerequisites: [] }]
  })
  sessionId = (await call(agent, "start_session", { eventId: crypto.randomUUID(), courseId: "meno" })).sessionId
}, 120_000)

afterAll(async () => {
  await w?.stop()
})

describe("the live socket in workerd", () => {
  it("sends the view as a page opens, then each change to every open page, and nothing for a read", async () => {
    const one = await openPage(`/api/live?course=meno&user=${LEARNER}`)
    const two = await openPage(`/api/live?course=meno&user=${LEARNER}`)
    const first = await one.next()
    expect(first._tag).toBe("SessionChanged")
    expect(first.view).toMatchObject({ courseId: "meno", session: { sessionId, agent: "Claude Code", ended: false } })
    expect((await two.next()).view.seq).toBe(first.view.seq)

    // The agent records a check: both pages hear of it.
    await recordCheck()
    const a = await one.next()
    const b = await two.next()
    expect(a.view.seq).toBeGreaterThan(first.view.seq)
    expect(b.view.seq).toBe(a.view.seq)

    // A read moves nothing, so no page hears about it.
    await call(web, "list_courses", {})
    expect(await one.quiet()).toBe(true)

    expect(await socketsOpen()).toBe(2)
    await one.close()
    await two.close()
    // A closed page lets go of its socket.
    for (let i = 0; i < 20 && (await socketsOpen()) > 0; i++) await new Promise((r) => setTimeout(r, 50))
    expect(await socketsOpen()).toBe(0)
  })

  it("feeds the page's own socket code, which decodes each view", async () => {
    const views = Socket.makeWebSocket(`${w.ws}/api/live?course=meno&user=${LEARNER}`).pipe(
      Effect.map(liveChanges),
      Stream.unwrap,
      Stream.take(2),
      Stream.runCollect,
      Effect.provide(Socket.layerWebSocketConstructorGlobal)
    )
    const result = await Effect.runPromise(Effect.gen(function*() {
      const fiber = yield* Effect.forkChild(views)
      yield* Effect.sleep("300 millis")
      yield* Effect.promise(recordCheck)
      return yield* Fiber.join(fiber)
    }))
    expect(result).toHaveLength(2)
    expect(result[1]!.seq).toBeGreaterThan(result[0]!.seq)
  })

  it("refuses a signed-out page and a course the learner doesn't have", async () => {
    await expect(openPage("/api/live?course=meno")).rejects.toThrow("refused")
    await expect(openPage(`/api/live?course=nosuch&user=${LEARNER}`)).rejects.toThrow("refused")
    // A browser says only that the socket didn't open, so the page's code gets a status of 0.
    const exit = await Effect.runPromise(
      Socket.makeWebSocket(`${w.ws}/api/live?course=nosuch&user=${LEARNER}`).pipe(
        Effect.map(liveChanges),
        Stream.unwrap,
        Stream.runCollect,
        Effect.provide(Socket.layerWebSocketConstructorGlobal),
        Effect.exit
      )
    )
    expect(Exit.isFailure(exit) && exit.cause.reasons.map((r) => (r._tag === "Fail" ? (r.error as any).status : -1))).toEqual([0])
  })
})
