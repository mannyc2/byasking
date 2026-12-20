/**
 * The live socket in workerd, the runtime Cloudflare runs: the real /api/live handler forwards the upgrade to the real
 * learner object on Durable Object SQLite, which accepts the socket as hibernatable and says each time the course moves.
 * The page side is the web app's own feed code.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { connect } from "node:net"
import { DateTime, Deferred, Effect, Exit, Stream } from "effect"
import * as Socket from "effect/socket/Socket"
import type { Principal } from "@tutor/core"
import {
  CourseId,
  EventId,
  HintCount,
  LearnerId,
  Level,
  type SessionHandle,
  SkillId,
  TokenId,
  TurnId
} from "@tutor/domain"
import { learnerClient, learnerPorts, MAX_LIVE_SOCKETS, type WireResult } from "@tutor/learner-store"
import { liveChanges } from "../../web/src/session/SessionFeed.ts"
import { type Running, startWorkerd } from "./workerd/harness.ts"

const LEARNER = LearnerId.make("lrn_live")
const agent: Principal = {
  learnerId: LEARNER,
  tokenId: TokenId.make("tok_cc"),
  client: "personal",
  agent: "claude_code",
  scopes: ["tutor:read", "tutor:write"],
  jurisdiction: "g"
}
const meno = CourseId.make("meno")
const skillId = SkillId.make("meno")
const eventId = () => EventId.make(crypto.randomUUID())

let w: Running
let sessionId: SessionHandle

/** The agent's own store, over the same calls the Worker makes. */
const { store, transcripts } = learnerPorts(
  learnerClient((method, wire) =>
    Effect.promise(async () => {
      const res = await fetch(`${w.http}/test/call`, {
        method: "POST",
        body: JSON.stringify({ learnerId: LEARNER, method, wire })
      })
      if (!res.ok) throw new Error(`${method} failed: ${await res.text()}`)
      return res.json<WireResult>()
    })
  ),
  agent
)

/** A change the page shows: the agent records a check in the open session. */
const recordCheck = Effect.suspend(() =>
  store.recordCheck(
    {
      eventId: eventId(),
      sessionId,
      skillId,
      kind: "practice",
      outcome: "correct",
      prompted: false,
      hintCount: HintCount.make(0),
      targetLevel: Level.make(1)
    },
    { outcome: "correct", grader: { _tag: "Agent" } }
  )
)

/** A page's socket, with the messages it got so far and a way to wait for the next one. */
const openPage = async (path: string) => {
  const socket = new WebSocket(`${w.ws}${path}`)
  const got: Array<any> = []
  const waiting: Array<(m: any) => void> = []
  socket.addEventListener("message", (e) => {
    const m = JSON.parse(String(e.data))
    const next = waiting.shift()
    if (next === undefined) got.push(m)
    else next(m)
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
    close: () =>
      new Promise<void>((resolve) => {
        socket.addEventListener("close", () => resolve(), { once: true })
        socket.close(1000, "page closed")
      })
  }
}

/** A page's socket a browser leaves by going to another page: it closes with 1001, which scripts can't send. */
const openAndGoAway = (path: string) =>
  new Promise<{ readonly code: number }>((resolve, reject) => {
    const socket = connect(Number(new URL(w.http).port), "127.0.0.1")
    const key = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64")
    socket.write(
      `GET ${path} HTTP/1.1\r\nHost: tutor\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n` +
        `Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${key}\r\n\r\n`
    )
    let upgraded = false
    socket.on("error", reject)
    socket.on("data", (data: Buffer) => {
      if (!upgraded) {
        upgraded = true
        // A masked close frame with a zero mask, holding the code.
        socket.write(Buffer.from([0x88, 0x82, 0, 0, 0, 0, 1001 >> 8, 1001 & 0xff]))
      } else if (data[0] === 0x88) {
        resolve({ code: data.length >= 4 ? data.readUInt16BE(2) : 1005 })
        socket.destroy()
      }
    })
  })

/** Waits for the object to let go of its closed sockets, and returns how many it still holds. */
const settled = async (want: number) => {
  for (let i = 0; i < 40 && (await socketsOpen()) !== want; i++) await new Promise((r) => setTimeout(r, 50))
  return socketsOpen()
}

const socketsOpen = async () => (await fetch(`${w.http}/test/sockets?learner=${LEARNER}`)).json<number>()

beforeAll(async () => {
  w = await startWorkerd()
  sessionId = await Effect.runPromise(
    Effect.gen(function* () {
      yield* store.createCourse({
        eventId: eventId(),
        courseId: meno,
        title: "Meno's paradox",
        skills: [{ id: skillId, name: "Meno's paradox", prerequisites: [] }]
      })
      return (yield* store.startSession({ eventId: eventId(), courseId: meno })).sessionId
    })
  )
}, 120_000)

afterAll(async () => {
  await w?.stop()
})

describe("the live socket in workerd", () => {
  it("tells every open page of each change, and nobody of a read", async () => {
    const one = await openPage(`/api/live?course=meno&user=${LEARNER}`)
    const two = await openPage(`/api/live?course=meno&user=${LEARNER}`)
    const elsewhere = await openPage(`/api/live?course=ethics&user=${LEARNER}`)
    await Effect.runPromise(recordCheck)
    const heard = await one.next()
    expect(heard).toEqual({ _tag: "ProjectionChanged", courseId: "meno", seq: expect.any(Number) })
    expect(await two.next()).toEqual(heard)

    // The page reads the course when it hears of a change, which must not count as another change.
    const course = await Effect.runPromise(store.getCourse({ courseId: meno }))
    expect(course).toMatchObject({ title: "Meno's paradox", activeAgent: "claude_code" })
    expect(await one.quiet()).toBe(true)
    expect(await elsewhere.quiet(0)).toBe(true)

    expect(await socketsOpen()).toBe(3)
    for (const page of [one, two, elsewhere]) await page.close()
    // A closed page lets go of its socket.
    expect(await settled(0)).toBe(0)
  })

  it("lets go of the socket of a page that went away", async () => {
    await settled(0)
    expect(await openAndGoAway(`/api/live?course=meno&user=${LEARNER}`)).toEqual({ code: expect.any(Number) })
    expect(await settled(0)).toBe(0)
  })

  it(`holds ${MAX_LIVE_SOCKETS} pages of one learner, and refuses the next until one closes`, async () => {
    await settled(0)
    const path = `/api/live?course=meno&user=${LEARNER}`
    const pages = await Promise.all(Array.from({ length: MAX_LIVE_SOCKETS }, () => openPage(path)))
    await expect(openPage(path)).rejects.toThrow("refused")
    await pages[0]!.close()
    expect(await settled(MAX_LIVE_SOCKETS - 1)).toBe(MAX_LIVE_SOCKETS - 1)
    const again = await openPage(path)
    for (const page of [again, ...pages.slice(1)]) await page.close()
    expect(await settled(0)).toBe(0)
  })

  it("feeds the page's own socket code: once as it opens, then at each change", async () => {
    const heard = await Effect.runPromise(
      Effect.gen(function* () {
        const open = yield* Deferred.make<void>()
        yield* Effect.forkChild(Effect.andThen(Deferred.await(open), recordCheck))
        const socket = yield* Socket.makeWebSocket(`${w.ws}/api/live?course=meno&user=${LEARNER}`)
        return yield* liveChanges(socket).pipe(
          Stream.tap(() => Deferred.succeed(open, undefined)),
          Stream.take(2),
          Stream.runCollect,
          Effect.timeout("5 seconds")
        )
      }).pipe(Effect.provide(Socket.layerWebSocketConstructorGlobal))
    )
    expect(heard).toHaveLength(2)
  })

  it("refuses a signed-out page", async () => {
    await expect(openPage("/api/live?course=meno")).rejects.toThrow("refused")
    // A browser says only that the socket didn't open, so the page's code gets a status of 0.
    const exit = await Effect.runPromiseExit(
      Socket.makeWebSocket(`${w.ws}/api/live?course=meno`).pipe(
        Effect.map(liveChanges),
        Stream.unwrap,
        Stream.runCollect,
        Effect.provide(Socket.layerWebSocketConstructorGlobal)
      )
    )
    expect(exit).toEqual(Exit.fail(expect.objectContaining({ _tag: "ApiFailed", status: 0 })))
  })
})

describe("the learner's object on Durable Object SQLite", () => {
  it("takes the largest writes: a course of 200 skills, and 500 transcript turns at once", async () => {
    const skills = Array.from({ length: 200 }, (_, i) => ({
      id: SkillId.make(`s${i}`),
      name: `Skill ${i}`,
      prerequisites: i === 0 ? [] : [SkillId.make(`s${i - 1}`)]
    }))
    const courseId = CourseId.make("large")
    const turns = Array.from({ length: 500 }, (_, i) => ({
      turnId: TurnId.make(`t${i}`),
      externalSessionId: "conv",
      courseId,
      sessionId: null,
      role: "learner" as const,
      text: `Turn ${i}`,
      source: "hook",
      occurredAt: DateTime.makeUnsafe(i)
    }))
    const read = await Effect.runPromise(
      Effect.gen(function* () {
        yield* store.createCourse({ eventId: eventId(), courseId, title: "Large", skills })
        expect(yield* transcripts.appendTurns(turns)).toBe(500)
        const course = yield* store.getCourse({ courseId })
        yield* store.deleteCourse({ eventId: eventId(), courseId })
        return course
      })
    )
    expect(read.skills).toHaveLength(200)
    expect(await Effect.runPromise(transcripts.listTurns("conv"))).toEqual([])
  })
})
