import { describe, expect, it } from "@effect/vitest"
import { DateTime, Effect, Option, Redacted, Ref } from "effect"
import { noByoKey, SpendGovernance } from "@tutor/billing/governance"
import type { AgentStreamEvent } from "../src/events.ts"
import { ChatThreadStore } from "../src/threadStore.ts"
import { finish, json, text, toolCall } from "./support/scripted.ts"
import { billing, staged, StageLearner, turn } from "./support/stage.ts"
import { caller, checksOf, course, openSession, tables, uuid } from "./support/world.ts"

const drawn = {
  id: "b1",
  says: ["AND needs both."],
  scene: {
    _tag: "ArgumentMap",
    label: "AND",
    layout: "chain",
    premises: [{ id: "p", text: "AND needs both.", madeBy: "tutor", why: "The rule." }],
    conclusion: { id: "c", text: "So it is false.", madeBy: "tutor", why: "The answer." }
  },
  cues: []
}
const verdict = {
  outcome: "correct",
  misconceptions: [],
  resolvedMisconceptions: [],
  confidence: "high",
  rationale: "Right."
}
const answer = (sessionId: string) => ({
  eventId: uuid(7),
  sessionId,
  skillId: tables,
  kind: "practice",
  prompted: false,
  hintCount: 0,
  targetLevel: 1,
  question: "What is true AND false?"
})

/** What `finish` costs on Haiku 5.5 by default: ten tokens in at 10 micro-cents, five out at 50. */
const CALL = 350

const spentBy = Effect.flatMap(SpendGovernance, (governance) => governance.usage(caller.learnerId, noByoKey)).pipe(
  Effect.map(({ sources, spend }) => ({
    total: spend.usedMicroCents,
    calls: Object.fromEntries(sources.filter(({ calls }) => calls > 0).map(({ calls, source }) => [source, calls]))
  }))
)
const saved = ChatThreadStore.use((threads) => threads.load({ learnerId: caller.learnerId, courseId: course }))
const tags = (events: ReadonlyArray<AgentStreamEvent>) => events.map((event) => event._tag)
const notices = (events: ReadonlyArray<AgentStreamEvent>) => events.filter((event) => event._tag === "SpendNotice")

describe("a hosted turn's spending", () => {
  it.effect("counts every model call: each round, the grade and the beat", () =>
    Effect.gen(function* () {
      const sessionId = yield* openSession
      const world = yield* staged(sessionId, {
        stream: [
          [toolCall("c1", "record_answer", answer(sessionId)), finish("tool-calls")],
          [...text("t1", "Right."), finish("stop")]
        ],
        generate: [json(verdict), json(drawn)]
      })
      const [events, spent] = yield* Effect.all([turn("False.", sessionId), spentBy]).pipe(Effect.provide(world.layer))
      expect(tags(events)).toEqual(["ToolCall", "ToolResult", "TextDelta", "BeatReady", "Done"])
      expect(spent).toEqual({ total: 4 * CALL, calls: { chat: 2, grader: 1, beat_writer: 1 } })
      expect(yield* checksOf(tables)).toHaveLength(1)
    }).pipe(Effect.provide(StageLearner))
  )

  it.effect("counts a reply we couldn't use", () =>
    Effect.gen(function* () {
      const sessionId = yield* openSession
      const world = yield* staged(sessionId, {
        stream: [[...text("t1", "AND needs both."), finish("stop")]],
        generate: [json({ scene: "<img>" })]
      })
      const [events, spent] = yield* Effect.all([turn("What is AND?", sessionId), spentBy]).pipe(
        Effect.provide(world.layer)
      )
      expect(tags(events)).toEqual(["TextDelta", "Done"])
      expect(spent.calls).toEqual({ chat: 1, beat_writer: 1 })
    }).pipe(Effect.provide(StageLearner))
  )

  it.effect("says once that 80% is used, and when the budget starts over", () =>
    Effect.gen(function* () {
      const sessionId = yield* openSession
      const world = yield* staged(
        sessionId,
        {
          stream: [
            [toolCall("c1", "list_courses", {}), finish("tool-calls", 170, 0)],
            [...text("t1", "AND needs both."), finish("stop", 1, 0)]
          ],
          generate: [json(drawn)]
        },
        { money: billing(2100) }
      )
      const events = yield* turn("What is AND?", sessionId).pipe(Effect.provide(world.layer))
      expect(notices(events)).toEqual([
        { _tag: "SpendNotice", level: "warning", percentUsed: 80, resetsAt: DateTime.makeUnsafe("1970-02-01") }
      ])
      expect(events.at(-1)?._tag).toBe("Done")
    }).pipe(Effect.provide(StageLearner))
  )

  it.effect("stops before the next round once the budget is gone, with no tool left running", () =>
    Effect.gen(function* () {
      const sessionId = yield* openSession
      const world = yield* staged(
        sessionId,
        {
          stream: [
            [toolCall("c1", "record_answer", answer(sessionId)), finish("tool-calls")],
            [...text("t1", "Never asked for."), finish("stop")]
          ],
          generate: [json(verdict)]
        },
        { money: billing(2 * CALL) }
      )
      const [events, thread, again] = yield* Effect.all([
        turn("False.", sessionId),
        saved,
        turn("Hello?", sessionId)
      ]).pipe(Effect.provide(world.layer))
      expect(tags(events)).toEqual(["ToolCall", "ToolResult", "SpendNotice", "Failed"])
      expect(events[2]).toMatchObject({ level: "exhausted", percentUsed: 100 })
      expect(events[3]).toMatchObject({ error: "BudgetExhausted", message: expect.stringContaining("1970-02-01") })
      // The answer was graded and kept before the turn stopped. Only the talk is dropped.
      expect(yield* checksOf(tables)).toHaveLength(1)
      expect(thread).toEqual(Option.none())
      // The next turn never reaches the model.
      expect(tags(again)).toEqual(["SpendNotice", "Failed"])
      expect(yield* Ref.get(world.sent)).toHaveLength(2)
    }).pipe(Effect.provide(StageLearner))
  )

  it.effect("finishes a reply that used the last of the budget, without a drawing", () =>
    Effect.gen(function* () {
      const sessionId = yield* openSession
      const world = yield* staged(
        sessionId,
        { stream: [[...text("t1", "AND needs both."), finish("stop")]] },
        { money: billing(CALL) }
      )
      const [events, thread] = yield* Effect.all([turn("What is AND?", sessionId), saved]).pipe(
        Effect.provide(world.layer)
      )
      expect(tags(events)).toEqual(["TextDelta", "SpendNotice", "Done"])
      expect(Option.isSome(thread)).toBe(true)
    }).pipe(Effect.provide(StageLearner))
  )

  it.effect("needs the paid plan on our key", () =>
    Effect.gen(function* () {
      const sessionId = yield* openSession
      const world = yield* staged(sessionId, {}, { money: billing(1_000_000, { paid: false }) })
      const events = yield* turn("Hi.", sessionId).pipe(Effect.provide(world.layer))
      expect(events).toMatchObject([{ _tag: "Failed", error: "NotEntitled" }])
    }).pipe(Effect.provide(StageLearner))
  )

  it.effect("counts nothing and warns of nothing on the learner's own key, whatever the budget", () =>
    Effect.gen(function* () {
      const sessionId = yield* openSession
      const byoKey = Option.some(Redacted.make("sk-ant-learner-0123456789abcdef"))
      const script = { stream: [[...text("t1", "AND needs both."), finish("stop")]], generate: [json(drawn)] }
      const world = yield* staged(sessionId, script, { byoKey, money: billing(0) })
      const [events, spent] = yield* Effect.all([turn("What is AND?", sessionId), spentBy]).pipe(
        Effect.provide(world.layer)
      )
      expect(tags(events)).toEqual(["TextDelta", "BeatReady", "Done"])
      expect(spent).toEqual({ total: 0, calls: {} })
    }).pipe(Effect.provide(StageLearner))
  )

  it.effect("never turns to our key when the learner's is malformed", () =>
    Effect.gen(function* () {
      const sessionId = yield* openSession
      const world = yield* staged(sessionId, {}, { byoKey: Option.some(Redacted.make("not-a-key")) })
      const events = yield* turn("Hi.", sessionId).pipe(Effect.provide(world.layer))
      expect(events).toMatchObject([{ _tag: "Failed", error: "ByoKeyRejected" }])
      expect(yield* Ref.get(world.sent)).toEqual([])
    }).pipe(Effect.provide(StageLearner))
  )
})
