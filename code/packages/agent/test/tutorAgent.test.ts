import { describe, expect, it } from "@effect/vitest"
import { practice, saved, tags, turn, verdict } from "./support/turns.ts"
import { Effect, Option, Redacted, Ref } from "effect"
import { AiError, Prompt } from "effect/ai"
import { AgentSettings, defaultAgentSettings } from "../src/clientMap.ts"
import { ByoKeyRejected } from "../src/errors.ts"
import type { AgentStreamEvent } from "@tutor/core/hosted/events"
import { trimThread } from "../src/prompt.ts"
import { aiError, finish, json, text, toolCall } from "./support/scripted.ts"
import { spentBy, staged, StageLearner } from "./support/stage.ts"
import { checksOf, openSession, tables } from "./support/world.ts"
import { testOver } from "../../domain/test/effectTest.ts"

const beat = {
  id: "b1",
  says: [{ text: "true AND false", signal: { link: "link1" } }, "is the case to look at."],
  scene: {
    _tag: "ArgumentMap",
    label: "AND",
    layout: "chain",
    premises: [
      { id: "p", text: "AND needs both sides true.", madeBy: "tutor", why: "The rule.", signal: { link: "link1" } }
    ],
    conclusion: { id: "c", text: "So true AND false is false.", madeBy: "tutor", why: "The answer." }
  },
  cues: []
}
const theirs = (key: string) => Option.some(Redacted.make(key))

const texts = (events: ReadonlyArray<AgentStreamEvent>) =>
  events.flatMap((event) => (event._tag === "TextDelta" ? [event.text] : [])).join("")

const test = testOver(StageLearner)

describe("TutorAgent", () => {
  test("streams a turn, runs the hosted tools, draws a beat and keeps the thread", function* () {
    const world = yield* staged(yield* openSession, {
      stream: [
        [toolCall("c1", "list_courses", {}), finish("tool-calls")],
        [...text("t1", "Hello! ", "What is true AND false?"), finish("stop")]
      ],
      generate: [json(beat)]
    })
    const [events, thread, spent] = yield* Effect.all([turn("Teach me logic."), saved, spentBy]).pipe(
      Effect.provide(world.layer)
    )
    expect(tags(events)).toEqual(["ToolCall", "ToolResult", "TextDelta", "TextDelta", "BeatReady", "Done"])
    expect(events[0]).toEqual({ _tag: "ToolCall", id: "c1", name: "list_courses" })
    expect(events[1]).toEqual({ _tag: "ToolResult", id: "c1", name: "list_courses", ok: true })
    expect(texts(events)).toBe("Hello! What is true AND false?")
    expect(events.at(-1)).toEqual({ _tag: "Done", finishReason: "stop", inputTokens: 20, outputTokens: 10 })
    expect(spent.calls).toEqual({ chat: 2, beat_writer: 1 })

    const sent = yield* Ref.get(world.sent)
    const system = sent[0]?.prompt.content[0]
    expect(system?.role).toBe("system")
    expect(JSON.stringify(system)).toContain("record_answer")
    expect(sent[0]?.tools.map((tool) => tool.name)).not.toContain("delete_course")

    expect(Option.isSome(thread)).toBe(true)
    expect(Option.getOrElse(thread, () => "")).not.toContain("Socratic tutor")
  })

  test("carries the thread into the next turn, and grades the learner's own words", function* () {
    const sessionId = yield* openSession
    const answer = practice(7, sessionId)
    const world = yield* staged(sessionId, {
      stream: [
        [...text("t1", "What is true AND false?"), finish("stop")],
        [toolCall("c2", "record_answer", answer), finish("tool-calls")],
        [...text("t2", "Right."), finish("stop")]
      ],
      generate: [json(beat), json(verdict), json(beat)]
    })
    const events = yield* Effect.andThen(
      turn("Quiz me.", sessionId),
      turn("False, since AND needs both.", sessionId)
    ).pipe(Effect.provide(world.layer))
    expect(events.at(-1)?._tag).toBe("Done")
    expect(events.find((event) => event._tag === "ToolResult")).toMatchObject({ name: "record_answer", ok: true })

    const sent = yield* Ref.get(world.sent)
    const second = sent.find((options) => JSON.stringify(options.prompt).includes("False, since AND needs both."))
    const history = JSON.stringify(second?.prompt.content)
    expect(history).toContain("Quiz me.")
    expect(history).toContain("What is true AND false?")
    const grading = sent.find(
      (options) => options.responseFormat.type === "json" && options.responseFormat.objectName === "grade"
    )
    expect(JSON.stringify(grading?.prompt)).toContain("False, since AND needs both.")
    expect((yield* checksOf(tables)).map((check) => check.outcome)).toEqual(["correct"])
  })

  test("stops at the step cap", function* () {
    const calls = [1, 2, 3].map((n) => [toolCall(`c${n}`, "list_courses", {}), finish("tool-calls")])
    const world = yield* staged(yield* openSession, { stream: calls })
    const events = yield* turn("Loop.").pipe(
      Effect.provide(world.layer),
      Effect.provideService(AgentSettings, { ...defaultAgentSettings, maxSteps: 2, beats: false })
    )
    expect(events.filter((event) => event._tag === "ToolCall")).toHaveLength(2)
    expect(events.at(-1)).toMatchObject({ _tag: "Done", finishReason: "tool-calls" })
  })

  test("ends with Failed and keeps nothing when a tool fails", function* () {
    const sessionId = yield* openSession
    const answer = practice(8, sessionId, "Q?")
    const world = yield* staged(sessionId, {
      stream: [[toolCall("c1", "record_answer", answer), finish("tool-calls")]],
      generate: [json(verdict, "content-filter")]
    })
    const [events, thread] = yield* Effect.all([turn("An answer."), saved]).pipe(Effect.provide(world.layer))
    expect(events.at(-1)).toMatchObject({ _tag: "Failed", error: "GradeUnavailable" })
    expect(events.some((event) => event._tag === "Done")).toBe(false)
    expect(thread).toEqual(Option.none())
    expect(yield* checksOf(tables)).toEqual([])
  })

  test("tells the learner their own key was refused, and a model failure in plain words", function* () {
    const sessionId = yield* openSession
    const refused = aiError(new AiError.AuthenticationError({ kind: "InvalidKey" }))
    const byo = yield* staged(sessionId, { stream: [refused] }, { byoKey: theirs("sk-ant-learner-0123456789abcdef") })
    const [failed] = yield* turn("Hi.").pipe(Effect.provide(byo.layer))
    expect(failed).toMatchObject({ _tag: "Failed", error: "ByoKeyRejected" })

    const ours = yield* staged(sessionId, { stream: [refused] })
    const [down] = yield* turn("Hi.").pipe(Effect.provide(ours.layer))
    expect(down).toMatchObject({ _tag: "Failed", error: "ModelUnavailable" })
    expect(JSON.stringify(down)).not.toContain("InvalidKey")
  })

  test("ends with Failed before any call when no model is granted", function* () {
    const { layer, sent } = yield* staged(yield* openSession, {}, { byoKey: theirs("not-a-key") })
    const events = yield* turn("Hi.").pipe(Effect.provide(layer))
    expect(events).toEqual([
      { _tag: "Failed", error: "ByoKeyRejected", message: new ByoKeyRejected({ problem: "malformed" }).message }
    ])
    expect(yield* Ref.get(sent)).toEqual([])
  })

  it("keeps whole exchanges when it trims a thread", () => {
    const thread = Prompt.make([
      { role: "user", content: "one" },
      { role: "assistant", content: "two" },
      { role: "user", content: "three" },
      { role: "assistant", content: "four" }
    ])
    const trimmed = trimThread(thread, 3)
    expect(trimmed.content.map((message) => message.role)).toEqual(["user", "assistant"])
    expect(JSON.stringify(trimmed)).toContain("three")
    expect(JSON.stringify(trimmed)).not.toContain("one")
    expect(trimThread(thread, 4)).toBe(thread)
  })
})
