import { describe, expect, it } from "@effect/vitest"
import { Effect, Ref, Schema } from "effect"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { DiagramStore } from "@tutor/core/ports/DiagramStore"
import { StageStore } from "@tutor/core/ports/StageStore"
import { AgentStreamEvent } from "../src/events.ts"
import { finish, json, text, toolCall } from "./support/scripted.ts"
import { staged, StageLearner, turn } from "./support/stage.ts"
import { caller, course, openSession, tables, uuid } from "./support/world.ts"

const flowchart = {
  title: "When AND is true",
  nodes: [
    { id: "a", label: "Both sides true" },
    { id: "b", label: "AND is true" }
  ],
  edges: [{ from: "a", to: "b" }]
}
const diagram = (n: number, sessionId: string, model: unknown = flowchart) => ({
  eventId: uuid(n),
  sessionId,
  courseId: course,
  skillId: tables,
  source: { _tag: "Model", type: "flowchart", model }
})
const beat = (n: number, sessionId: string) => ({
  eventId: uuid(n),
  sessionId,
  skillId: tables,
  title: "AND",
  scene: {
    _tag: "ArgumentMap",
    label: "AND",
    layout: "chain",
    premises: [{ id: "p", text: "AND needs both sides true.", madeBy: "tutor", why: "The rule." }],
    conclusion: { id: "c", text: "So true AND false is false.", madeBy: "tutor", why: "The answer." }
  },
  captions: [{ text: "One side is false." }],
  ask: { _tag: "Stage", says: { text: "Which part decides it?" } }
})
const tags = (events: ReadonlyArray<AgentStreamEvent>) => events.map((event) => event._tag)
/** Everything the model was sent, as JSON, one string for each request. */
const requests = (sent: ReadonlyArray<{ readonly prompt: unknown }>) => sent.map(({ prompt }) => JSON.stringify(prompt))

describe("TutorAgent.withStage", () => {
  it.effect("shows a diagram, streams it as it is stored, and draws nothing of its own on top", () =>
    Effect.gen(function* () {
      const sessionId = yield* openSession
      const world = yield* staged(sessionId, {
        stream: [
          [toolCall("c1", "show_diagram", diagram(10, sessionId)), finish("tool-calls")],
          [...text("t1", "Look at both sides."), finish("stop")]
        ]
      })
      const events = yield* turn("Show me AND.", sessionId).pipe(Effect.provide(world.layer))
      expect(tags(events)).toEqual(["ToolCall", "ToolResult", "DiagramReady", "TextDelta", "Done"])

      const shown = events.find((event) => event._tag === "DiagramReady")
      const [stored] = yield* DiagramStore.use((store) => store.listForCourse(course))
      expect(shown).toEqual({
        _tag: "DiagramReady",
        diagramId: stored?.diagramId,
        revision: 1,
        diagram: stored?.body
      })
      expect(stored?.body).toMatchObject({ version: 3, type: "flowchart", title: "When AND is true" })
      // Every store the turn touched was asked for by the caller's own principal.
      expect(new Set(world.asked.map((principal) => principal.learnerId))).toEqual(new Set([caller.learnerId]))
    }).pipe(Effect.provide(StageLearner))
  )

  it.effect("streams the next revision when it patches a diagram", () =>
    Effect.gen(function* () {
      const sessionId = yield* openSession
      const diagramId = `dgm_${uuid(10)}`
      const patch = {
        eventId: uuid(11),
        sessionId,
        diagramId,
        expectedRevision: 1,
        patch: [{ op: "replace", path: "/nodes/b/label", value: "AND holds" }]
      }
      const world = yield* staged(sessionId, {
        stream: [
          [toolCall("c1", "show_diagram", diagram(10, sessionId)), finish("tool-calls")],
          [toolCall("c2", "patch_diagram", patch), finish("tool-calls")],
          [...text("t1", "Now read it."), finish("stop")]
        ]
      })
      const events = yield* turn("Show me AND.", sessionId).pipe(Effect.provide(world.layer))
      const revisions = events.flatMap((event) => (event._tag === "DiagramReady" ? [event.revision] : []))
      expect(revisions).toEqual([1, 2])
      expect(JSON.stringify(events.findLast((event) => event._tag === "DiagramReady"))).toContain("AND holds")
    }).pipe(Effect.provide(StageLearner))
  )

  it.effect("hands a refused diagram and a malformed call back to the model, and the turn goes on", () =>
    Effect.gen(function* () {
      const sessionId = yield* openSession
      const dangling = { ...flowchart, edges: [{ from: "a", to: "zz" }] }
      const world = yield* staged(sessionId, {
        stream: [
          [toolCall("c1", "show_diagram", diagram(10, sessionId, dangling)), finish("tool-calls")],
          [toolCall("c2", "show_beat", { title: "No scene" }), finish("tool-calls")],
          [toolCall("c3", "show_diagram", diagram(11, sessionId)), finish("tool-calls")],
          [...text("t1", "There."), finish("stop")]
        ]
      })
      const events = yield* turn("Show me AND.", sessionId).pipe(Effect.provide(world.layer))
      expect(events.flatMap((event) => (event._tag === "ToolResult" ? [event.ok] : []))).toEqual([false, false, true])
      expect(events.at(-1)?._tag).toBe("Done")

      const [, second, third] = requests(yield* Ref.get(world.sent))
      expect(second).toContain("DiagramRejected")
      expect(second).toContain("zz")
      expect(third).toContain("ToolParameterValidationError")
    }).pipe(Effect.provide(StageLearner))
  )

  it.effect("looks for a saved beat before it draws, and puts the one it finds on the learner's stage", () =>
    Effect.gen(function* () {
      const sessionId = yield* openSession
      const world = yield* staged(sessionId, {
        stream: [
          [toolCall("c1", "find_beats", { courseId: course, skillId: tables }), finish("tool-calls")],
          [toolCall("c2", "show_beat", beat(12, sessionId)), finish("tool-calls")],
          [...text("t1", "One side is false."), finish("stop")]
        ]
      })
      const [events, kept] = yield* Effect.gen(function* () {
        const courses = yield* CourseStore
        const mine = { courseId: course, owner: caller.learnerId }
        yield* courses.createSharedCourse({
          ...mine,
          title: "Logic",
          description: "",
          skills: [{ id: tables, name: "Truth tables", prerequisites: [] }]
        })
        yield* courses.saveBeat({
          ...mine,
          skillId: tables,
          title: "AND, side by side",
          refs: [],
          payload: { saved: "before" },
          pinned: true
        })
        const told = yield* turn("Teach me AND.", sessionId)
        return [told, yield* StageStore.use((stage) => stage.listBeats({ sessionId }))] as const
      }).pipe(Effect.provide(world.layer))

      expect(tags(events)).toEqual(["ToolCall", "ToolResult", "ToolCall", "ToolResult", "TextDelta", "Done"])
      expect(kept.map(({ title }) => title)).toEqual(["AND"])
      const [first, second] = requests(yield* Ref.get(world.sent))
      expect(first).toContain("Call `find_beats` for the course and the skill first, every time")
      expect(first?.indexOf("find_beats")).toBeLessThan(first?.indexOf("show_diagram") ?? -1)
      expect(second).toContain("AND, side by side")
    }).pipe(Effect.provide(StageLearner))
  )

  it.effect("draws the reply when the tutor showed nothing", () =>
    Effect.gen(function* () {
      const sessionId = yield* openSession
      const drawn = {
        id: "b1",
        says: ["AND needs both."],
        scene: {
          _tag: "Diagram",
          label: "AND",
          nodes: [{ id: "a", text: "Both true", madeBy: "tutor", why: "The rule." }],
          edges: [],
          outline: [{ text: "Both sides are true", depth: 0 }],
          signals: {}
        },
        cues: []
      }
      const world = yield* staged(sessionId, {
        stream: [[...text("t1", "AND needs both."), finish("stop")]],
        generate: [json(drawn)]
      })
      const events = yield* turn("What is AND?", sessionId).pipe(Effect.provide(world.layer))
      expect(tags(events)).toEqual(["TextDelta", "BeatReady", "Done"])
    }).pipe(Effect.provide(StageLearner))
  )

  it.effect("sends events a page can read back", () =>
    Effect.gen(function* () {
      const sessionId = yield* openSession
      const world = yield* staged(sessionId, {
        stream: [
          [toolCall("c1", "show_diagram", diagram(10, sessionId)), finish("tool-calls")],
          [...text("t1", "Look."), finish("stop")]
        ]
      })
      const codec = Schema.fromJsonString(AgentStreamEvent)
      const events = yield* turn("Show me AND.", sessionId).pipe(Effect.provide(world.layer))
      const back = yield* Effect.forEach(events, (event) =>
        Effect.flatMap(Schema.encodeEffect(codec)(event), (line) => Schema.decodeEffect(codec)(line))
      )
      expect(back).toEqual(events)
      expect(tags(back)).toContain("DiagramReady")
    }).pipe(Effect.provide(StageLearner))
  )
})
