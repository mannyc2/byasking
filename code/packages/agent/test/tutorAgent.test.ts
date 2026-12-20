import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Ref, Stream } from "effect"
import { AiError, Prompt } from "effect/ai"
import type { SessionHandle } from "@tutor/domain"
import { AgentSettings, defaultAgentSettings } from "../src/clientMap.ts"
import { ByoKeyRejected } from "../src/errors.ts"
import type { AgentStreamEvent } from "../src/events.ts"
import { ByoKeys, ModelAccess, type ModelGrant } from "../src/modelAccess.ts"
import { ChatThreadStore } from "../src/threadStore.ts"
import { trimThread } from "../src/prompt.ts"
import { TutorAgent } from "../src/tutorAgent.ts"
import { aiError, finish, json, type Script, scripted, text, toolCall } from "./support/scripted.ts"
import { caller, checksOf, course, Learner, openSession, tables, uuid } from "./support/world.ts"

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
const verdict = {
  outcome: "correct",
  misconceptions: [],
  resolvedMisconceptions: [],
  confidence: "high",
  rationale: "Right."
}

const turn = (message: string, sessionId: Option.Option<SessionHandle> = Option.none()) =>
  Effect.gen(function* () {
    const agent = yield* TutorAgent
    const events = yield* Stream.runCollect(
      agent.turn({ learnerId: caller.learnerId, courseId: course, sessionId, message })
    )
    return Array.from(events)
  })

/** The hosted agent on a scripted model, paid for by us: what it was sent and what it counted. */
const hosted = (script: Script, grantWith: (grant: ModelGrant) => ModelGrant = (grant) => grant) =>
  Effect.gen(function* () {
    const model = yield* scripted(script)
    const spent = yield* Ref.make(0)
    const grant: ModelGrant = grantWith({
      payer: "platform",
      model: model.layer,
      charge: () => Effect.void,
      recordUsage: (tokens) => Ref.update(spent, (sum) => sum + tokens),
      refine: (error) => error
    })
    const access = Layer.succeed(ModelAccess, { grant: () => Effect.succeed(grant) })
    const layer = TutorAgent.layer.pipe(
      Layer.provideMerge(Layer.mergeAll(access, ByoKeys.none, ChatThreadStore.memory))
    )
    return { layer, sent: model.sent, spent }
  })

const saved = ChatThreadStore.use((threads) => threads.load({ learnerId: caller.learnerId, courseId: course }))
const texts = (events: ReadonlyArray<AgentStreamEvent>) =>
  events.flatMap((event) => (event._tag === "TextDelta" ? [event.text] : [])).join("")

describe("TutorAgent", () => {
  it.effect("streams a turn, runs the hosted tools, draws a beat and keeps the thread", () =>
    Effect.gen(function* () {
      const world = yield* hosted({
        stream: [
          [toolCall("c1", "list_courses", {}), finish("tool-calls")],
          [...text("t1", "Hello! ", "What is true AND false?"), finish("stop")]
        ],
        generate: [json(beat)]
      })
      const [events, thread] = yield* Effect.all([turn("Teach me logic."), saved]).pipe(Effect.provide(world.layer))
      expect(events.map((event) => event._tag)).toEqual([
        "ToolCall",
        "ToolResult",
        "TextDelta",
        "TextDelta",
        "BeatReady",
        "Done"
      ])
      expect(events[0]).toEqual({ _tag: "ToolCall", id: "c1", name: "list_courses" })
      expect(events[1]).toEqual({ _tag: "ToolResult", id: "c1", name: "list_courses", ok: true })
      expect(texts(events)).toBe("Hello! What is true AND false?")
      expect(events.at(-1)).toEqual({ _tag: "Done", finishReason: "stop", inputTokens: 20, outputTokens: 10 })
      expect(yield* Ref.get(world.spent)).toBe(30)

      const sent = yield* Ref.get(world.sent)
      const system = sent[0]?.prompt.content[0]
      expect(system?.role).toBe("system")
      expect(JSON.stringify(system)).toContain("record_answer")
      expect(sent[0]?.tools.map((tool) => tool.name)).not.toContain("delete_course")

      expect(Option.isSome(thread)).toBe(true)
      expect(Option.getOrElse(thread, () => "")).not.toContain("Socratic tutor")
    }).pipe(Effect.provide(Learner))
  )

  it.effect("carries the thread into the next turn, and grades the learner's own words", () =>
    Effect.gen(function* () {
      const sessionId = yield* openSession
      const answer = {
        eventId: uuid(7),
        sessionId,
        skillId: tables,
        kind: "practice",
        prompted: false,
        hintCount: 0,
        targetLevel: 1,
        question: "What is true AND false?"
      }
      const world = yield* hosted({
        stream: [
          [...text("t1", "What is true AND false?"), finish("stop")],
          [toolCall("c2", "record_answer", answer), finish("tool-calls")],
          [...text("t2", "Right."), finish("stop")]
        ],
        generate: [json(beat), json(verdict), json(beat)]
      })
      const events = yield* Effect.andThen(
        turn("Quiz me.", Option.some(sessionId)),
        turn("False, since AND needs both.", Option.some(sessionId))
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
    }).pipe(Effect.provide(Learner))
  )

  it.effect("stops at the step cap", () =>
    Effect.gen(function* () {
      const calls = [1, 2, 3].map((n) => [toolCall(`c${n}`, "list_courses", {}), finish("tool-calls")])
      const world = yield* hosted({ stream: calls })
      const events = yield* turn("Loop.").pipe(
        Effect.provide(world.layer),
        Effect.provideService(AgentSettings, { ...defaultAgentSettings, maxSteps: 2, beats: false })
      )
      expect(events.filter((event) => event._tag === "ToolCall")).toHaveLength(2)
      expect(events.at(-1)).toMatchObject({ _tag: "Done", finishReason: "tool-calls" })
    }).pipe(Effect.provide(Learner))
  )

  it.effect("ends with Failed and keeps nothing when a tool fails", () =>
    Effect.gen(function* () {
      const sessionId = yield* openSession
      const answer = {
        eventId: uuid(8),
        sessionId,
        skillId: tables,
        kind: "practice",
        prompted: false,
        hintCount: 0,
        targetLevel: 1,
        question: "Q?"
      }
      const world = yield* hosted({
        stream: [[toolCall("c1", "record_answer", answer), finish("tool-calls")]],
        generate: [json(verdict, "content-filter")]
      })
      const [events, thread] = yield* Effect.all([turn("An answer."), saved]).pipe(Effect.provide(world.layer))
      expect(events.at(-1)).toMatchObject({ _tag: "Failed", error: "GradeUnavailable" })
      expect(events.some((event) => event._tag === "Done")).toBe(false)
      expect(thread).toEqual(Option.none())
      expect(yield* checksOf(tables)).toEqual([])
    }).pipe(Effect.provide(Learner))
  )

  it.effect("tells the learner their own key was refused, and a model failure in plain words", () =>
    Effect.gen(function* () {
      const refused = aiError(new AiError.AuthenticationError({ kind: "InvalidKey" }))
      const byo = yield* hosted({ stream: [refused] }, (grant) => ({
        ...grant,
        payer: "byo",
        refine: (error) => (AiError.isAiError(error) ? new ByoKeyRejected({ problem: "invalid" }) : error)
      }))
      const [failed] = yield* turn("Hi.").pipe(Effect.provide(byo.layer))
      expect(failed).toMatchObject({ _tag: "Failed", error: "ByoKeyRejected" })

      const ours = yield* hosted({ stream: [refused] })
      const [down] = yield* turn("Hi.").pipe(Effect.provide(ours.layer))
      expect(down).toMatchObject({ _tag: "Failed", error: "ModelUnavailable" })
      expect(JSON.stringify(down)).not.toContain("InvalidKey")
    }).pipe(Effect.provide(Learner))
  )

  it.effect("ends with Failed before any call when no model is granted", () =>
    Effect.gen(function* () {
      const access = Layer.succeed(ModelAccess, {
        grant: () => Effect.fail(new ByoKeyRejected({ problem: "malformed" }))
      })
      const layer = TutorAgent.layer.pipe(Layer.provide(Layer.mergeAll(access, ByoKeys.none, ChatThreadStore.memory)))
      const events = yield* turn("Hi.").pipe(Effect.provide(layer))
      expect(events).toEqual([
        { _tag: "Failed", error: "ByoKeyRejected", message: new ByoKeyRejected({ problem: "malformed" }).message }
      ])
    }).pipe(Effect.provide(Learner))
  )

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
