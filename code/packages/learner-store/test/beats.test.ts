import { DatabaseSync } from "node:sqlite"
import { describe, expect, it } from "@effect/vitest"
import { DateTime, Effect, Fiber, Layer, Result, Schema } from "effect"
import { TestClock } from "effect/testing"
import { McpProtocol, McpServer, McpTest } from "effect/ai"
import {
  createCourse,
  CurrentPrincipal,
  endSession,
  getSession,
  giveAnswer,
  LearnerStore,
  Principal,
  readAnswer,
  showBeat,
  startSession,
  type StoreContract,
  TutorRegistrations
} from "@tutor/core"
import { ladderNext } from "@tutor/scheduler"
import { LearnerEngine } from "../src/engine.ts"
import { inProcessStore } from "../src/inProcess.ts"
import { runCall } from "../src/waiting.ts"
import { nodeSql } from "./nodeSql.ts"

const agent = Schema.decodeUnknownSync(Principal)({
  learnerId: "lrn_1",
  tokenId: "tok_cc",
  client: "personal",
  agent: "claude_code",
  scopes: ["tutor:write"],
  timeZone: "UTC"
})
const web = Schema.decodeUnknownSync(Principal)({
  learnerId: "lrn_1",
  tokenId: "web:lrn_1",
  client: "web",
  agent: "web",
  scopes: ["tutor:read", "tutor:write"],
  timeZone: "UTC"
})

let n = 0
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`
const now = DateTime.makeUnsafe("2026-12-17T12:00:00Z") as DateTime.Utc

const newEngine = () => new LearnerEngine(nodeSql(new DatabaseSync(":memory:")), { schedule: ladderNext, newId: () => `s${++n}` })

const call = <C extends StoreContract>(e: LearnerEngine, c: C, input: unknown, p = agent) =>
  e.handle(p, c, Schema.decodeUnknownSync(c.input as any)(input) as any, now)
const ok = <A>(r: Result.Result<A, unknown>): A => {
  if (Result.isFailure(r)) throw new Error(`expected success, got ${JSON.stringify(r.failure)}`)
  return r.success
}
const err = (r: Result.Result<unknown, unknown>): any => {
  if (Result.isSuccess(r)) throw new Error("expected a failure")
  return r.failure
}

/** Meno's argument, as the approved session screen shows it. */
export const menoBeat = {
  skillId: "meno",
  captions: ["Meno says inquiry is impossible. Here is his argument.", "It rests on the first premise."],
  scene: {
    _tag: "Diagram",
    nodes: [
      { id: "p1", text: "You either know a thing or you don't.", why: "Meno's first premise.", step: 1, signal: { link: "link1" } },
      { id: "p2", text: "If you know it, you can't inquire into it.", why: "Meno's second premise." },
      { id: "p3", text: "If you don't, you can't inquire either.", why: "Meno's third premise." },
      { id: "c", text: "So inquiry is impossible.", why: "What Meno concludes." }
    ],
    joins: [{ from: ["p1", "p2", "p3"], to: "c" }]
  },
  cues: [{ caption: 1, word: 3, step: 1 }],
  ask: { _tag: "stage", prompt: "Which premise would you question?", pick: "node" }
}

const setUp = () => {
  const e = newEngine()
  ok(call(e, createCourse, {
    eventId: uuid(),
    courseId: "meno",
    title: "Meno's paradox",
    skills: [{ id: "meno", name: "Meno's paradox", prerequisites: [] }]
  }))
  const { sessionId } = ok(call(e, startSession, { eventId: uuid(), courseId: "meno" }))
  return { e, sessionId }
}

describe("beats in the learner's store", () => {
  it("shows a checked beat, takes the learner's answer once, and hands it to read_answer", () => {
    const { e, sessionId } = setUp()
    const shown = ok(call(e, showBeat, { eventId: uuid(), sessionId, beat: menoBeat }))
    expect(shown.beatId).toMatch(/^b_[0-9a-f]{64}$/)
    expect(shown.sessionPath).toBe("/session/meno")

    expect(ok(call(e, readAnswer, { sessionId, beatId: shown.beatId }))).toEqual({ status: "waiting", answer: null })

    const view = ok(call(e, getSession, { courseId: "meno" }, web))
    expect(view.session).toMatchObject({ sessionId, agent: "Claude Code", ended: false })
    expect(view.beats).toHaveLength(1)
    expect(view.beats[0]!.beat.madeBy).toBe("agent")
    expect(view.beats[0]!.answer).toBeNull()

    ok(call(e, giveAnswer, { eventId: uuid(), courseId: "meno", beatId: shown.beatId, text: " The first one ", picked: ["p1"] }, web))
    const read = ok(call(e, readAnswer, { sessionId, beatId: shown.beatId }))
    expect(read.status).toBe("answered")
    expect(read.answer).toMatchObject({ text: "The first one", picked: ["p1"], pickedText: ["You either know a thing or you don't."] })

    const again = err(call(e, giveAnswer, { eventId: uuid(), courseId: "meno", beatId: shown.beatId, text: "No", picked: [] }, web))
    expect(again._tag).toBe("AnswerRejected")
    expect(ok(call(e, getSession, { courseId: "meno" }, web)).beats[0]!.answer?.text).toBe("The first one")
  })

  it("stores one body for a beat shown twice, and answers only the beat showing", () => {
    const { e, sessionId } = setUp()
    const first = ok(call(e, showBeat, { eventId: uuid(), sessionId, beat: menoBeat }))
    const textAsk = { ...menoBeat, ask: { _tag: "text", prompt: "Say why in your own words." } }
    const second = ok(call(e, showBeat, { eventId: uuid(), sessionId, beat: textAsk }))
    const third = ok(call(e, showBeat, { eventId: uuid(), sessionId, beat: menoBeat }))
    expect(third.beatId).toBe(first.beatId)
    expect(second.beatId).not.toBe(first.beatId)
    expect(ok(call(e, getSession, { courseId: "meno" }, web)).beats.map((b) => b.beatId)).toEqual([
      first.beatId,
      second.beatId,
      first.beatId
    ])
    const stale = err(call(e, giveAnswer, { eventId: uuid(), courseId: "meno", beatId: second.beatId, text: "x", picked: [] }, web))
    expect(stale._tag).toBe("NoBeatShowing")
  })

  it("refuses a beat with every problem named", () => {
    const { e, sessionId } = setUp()
    const bad = {
      ...menoBeat,
      skillId: "nope",
      captions: ["See [[Meno 80d]] and https://example.com"],
      scene: { ...menoBeat.scene, joins: [{ from: ["p1", "zz"], to: "c" }] },
      cues: [{ caption: 0, word: 99, step: 4 }]
    }
    const refused = err(call(e, showBeat, { eventId: uuid(), sessionId, beat: bad }))
    expect(refused._tag).toBe("BeatRejected")
    const all = refused.problems.join("\n")
    expect(all).toContain(`skillId "nope" isn't in this course`)
    expect(all).toContain("citation in [[ ]]")
    expect(all).toContain(`names "zz", which isn't a node`)
    expect(all).toContain("cues[0].word is 99")
    expect(all).toContain("cues[0].step is 4")
  })

  it("rejects answers that don't fit the ask, and answers after the session ends", () => {
    const { e, sessionId } = setUp()
    const shown = ok(call(e, showBeat, { eventId: uuid(), sessionId, beat: menoBeat }))
    expect(err(call(e, giveAnswer, { eventId: uuid(), courseId: "meno", beatId: shown.beatId, text: null, picked: [] }, web)).reason)
      .toBe("Press a part of the picture, or type your answer")
    expect(err(call(e, giveAnswer, { eventId: uuid(), courseId: "meno", beatId: shown.beatId, text: null, picked: ["zz"] }, web)).reason)
      .toBe("Press up to three parts of the picture")
    ok(call(e, endSession, { eventId: uuid(), sessionId, summary: "Done." }))
    expect(err(call(e, giveAnswer, { eventId: uuid(), courseId: "meno", beatId: shown.beatId, text: "x", picked: [] }, web))._tag)
      .toBe("NoBeatShowing")
    expect(ok(call(e, getSession, { courseId: "meno" }, web)).session?.ended).toBe(true)
  })

  it.effect("read_answer waits for the answer, and returns as soon as it comes", () =>
    Effect.gen(function*() {
      const { e, sessionId } = setUp()
      const shown = ok(call(e, showBeat, { eventId: uuid(), sessionId, beat: menoBeat }))
      const waiting = yield* Effect.forkChild(
        runCall(e, agent, readAnswer, { sessionId, beatId: shown.beatId, waitSeconds: 20 } as any)
      )
      yield* TestClock.adjust("3 seconds")
      ok(call(e, giveAnswer, { eventId: uuid(), courseId: "meno", beatId: shown.beatId, text: "p1 is false", picked: [] }, web))
      yield* TestClock.adjust("1 second")
      const result = ok(yield* Fiber.join(waiting)) as any
      expect(result.status).toBe("answered")
      expect(result.answer.text).toBe("p1 is false")
    }))

  it.effect("a long poll of the session page wakes on the next write, or gives up after its wait", () =>
    Effect.gen(function*() {
      const { e, sessionId } = setUp()
      const before = ok(call(e, getSession, { courseId: "meno" }, web))
      const poll = yield* Effect.forkChild(runCall(e, web, getSession, { courseId: "meno", afterSeq: before.seq, waitSeconds: 10 } as any))
      yield* TestClock.adjust("2 seconds")
      ok(call(e, showBeat, { eventId: uuid(), sessionId, beat: menoBeat }))
      yield* TestClock.adjust("1 second")
      const woke = ok(yield* Fiber.join(poll)) as any
      expect(woke.seq).toBeGreaterThan(before.seq)
      expect(woke.beats).toHaveLength(1)

      const idle = yield* Effect.forkChild(runCall(e, web, getSession, { courseId: "meno", afterSeq: woke.seq, waitSeconds: 5 } as any))
      yield* TestClock.adjust("6 seconds")
      expect((ok(yield* Fiber.join(idle)) as any).seq).toBe(woke.seq)
    }))
})

describe("beats over MCP", () => {
  it.effect("an agent shows a beat, the learner answers on the page, and read_answer returns it", () =>
    Effect.gen(function*() {
      const e = newEngine()
      const asCaller = McpServer.middleware<{ provides: CurrentPrincipal | LearnerStore }>()((effect) =>
        effect.pipe(Effect.provideService(CurrentPrincipal, agent), Effect.provideService(LearnerStore, inProcessStore(e, agent))), {
        global: true
      })
      const c: any = yield* (McpTest.makeClient(TutorRegistrations.pipe(Layer.provide(asCaller)) as any, {
        protocols: [McpProtocol.v2026_07_28]
      }) as Effect.Effect<any, never, import("effect").Scope.Scope>)
      yield* c.callTool({
        name: "create_course",
        arguments: { eventId: uuid(), courseId: "meno", title: "Meno", skills: [{ id: "meno", name: "Meno", prerequisites: [] }] }
      })
      const started = yield* c.callTool({ name: "start_session", arguments: { eventId: uuid(), courseId: "meno" } })
      const sessionId = started.structuredContent.sessionId
      const refused = yield* c.callTool({
        name: "show_beat",
        arguments: { eventId: uuid(), sessionId, beat: { ...menoBeat, captions: ["Read [[Meno 80d]]."], cues: [] } }
      })
      expect(refused.isError).toBe(true)
      expect(JSON.stringify(refused.content)).toContain("Fix: correct each problem")
      const shown = yield* c.callTool({ name: "show_beat", arguments: { eventId: uuid(), sessionId, beat: menoBeat } })
      expect(shown.isError).toBe(false)
      const beatId = shown.structuredContent.beatId
      ok(call(e, giveAnswer, { eventId: uuid(), courseId: "meno", beatId, text: null, picked: ["p2"] }, web))
      const read = yield* c.callTool({ name: "read_answer", arguments: { sessionId, beatId, waitSeconds: 0 } })
      expect(read.structuredContent).toMatchObject({ status: "answered", answer: { pickedText: ["If you know it, you can't inquire into it."] } })
    }).pipe(Effect.scoped) as Effect.Effect<void, unknown>)
})
