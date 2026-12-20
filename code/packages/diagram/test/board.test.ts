import * as Board from "@effect-diagram/board/Board"
import * as Layers from "@effect-diagram/board/Layers"
import { TestSession } from "@effect-diagram/testing/testing"
import { describe, expect, it, layer } from "@effect/vitest"
import type { Model_ as Flowchart } from "@effect-diagram/types/types/flowchart"
import { Deferred, Effect, Option, Schema, Stream, SubscriptionRef } from "effect"
import {
  applyServerPatch,
  boardActionStream,
  extractBoardAction,
  makeTutorBoard,
  type TutorBoardOptions,
  tutorBoardOptions
} from "../src/board.ts"
import { resolveDiagramType } from "../src/engine.ts"
import { DiagramRefused } from "../src/problem.ts"
import { TutorBoardAction } from "../src/types.ts"
import { steps } from "./fixtures.ts"

/** A tutor board with hands on it, and everything the learner has been heard to do. */
const open = (options: TutorBoardOptions = {}) =>
  Effect.gen(function* () {
    const made = yield* tutorBoardOptions("flowchart", steps, { width: 640, ...options })
    const hands = yield* TestSession.make(resolveDiagramType("flowchart"))(steps, made.options)
    const board = yield* made.attach(hands.board)
    const heard: Array<TutorBoardAction> = []
    const listening = yield* Deferred.make<void>()
    yield* Effect.forkScoped(
      boardActionStream(board).pipe(
        Stream.onStart(Deferred.succeed(listening, undefined)),
        Stream.runForEach((action) => Effect.sync(() => void heard.push(action)))
      )
    )
    yield* Deferred.await(listening)
    yield* hands.settle
    const labels = Effect.map(hands.state, ({ model }) =>
      (model as Flowchart).nodes.map(({ id, label }) => `${id}:${label}`)
    )
    /** The order drops have put parts in across the page, the flowchart's own left out. */
    const order = Effect.map(hands.state, ({ model }) =>
      ((model as Flowchart).layout?.rules ?? []).flatMap((rule) =>
        rule._tag === "Order" && Array.isArray(rule.targets) ? [rule.targets.join(" ")] : []
      )
    )
    /** Drags one part to the far side of another. */
    const dragPast = (part: string, other: string) =>
      Effect.gen(function* () {
        const [from, to] = [yield* hands.at(part), yield* hands.at(other)]
        yield* hands.drag(from, { x: to.x + Math.sign(to.x - from.x) * 30, y: to.y })
        yield* hands.settle
      })
    return { ...hands, board, heard, labels, order, dragPast }
  })

const told = ({ kind, label, part }: TutorBoardAction) => [kind, part, label]

layer(Layers.test)("a tutor board", (it) => {
  it.effect("picks a part by a press or by the keys, and tells the two apart", () =>
    Effect.gen(function* () {
      const { at, heard, key, press, state } = yield* open()
      yield* press(yield* at("nodes/b"))
      expect((yield* state).selection).toEqual(["nodes/b"])
      expect(heard).toEqual([{ kind: "press", part: "nodes/b", picked: ["nodes/b"], label: "B" }])

      yield* key("Tab")
      expect(heard.at(-1)).toMatchObject({ kind: "select", picked: (yield* state).selection })
    })
  )

  it.effect("drags a part to a new place as one step, with words and a patch, and undoes it", () =>
    Effect.gen(function* () {
      const { board, dragPast, heard, order, state } = yield* open()
      yield* dragPast("nodes/b", "nodes/a")
      expect(yield* order).toEqual(["b a"])
      expect((yield* state).canUndo).toBe(true)
      expect(heard.map(told)).toContainEqual(["drag", "nodes/b", "Move B before A"])
      expect(heard.find(({ kind }) => kind === "drag")?.patch?.length).toBeGreaterThan(0)
      for (const action of heard) expect(Schema.is(TutorBoardAction)(action)).toBe(true)

      yield* board.undo
      expect(yield* order).toEqual([])
      yield* board.redo
      expect(yield* order).toEqual(["b a"])
    })
  )

  it.effect("keeps what the text says where and as it is", () =>
    Effect.gen(function* () {
      const { board, dragPast, heard, labels, order, state } = yield* open()
      yield* dragPast("nodes/a", "nodes/b")
      expect(yield* order).toEqual([])
      expect((yield* state).canUndo).toBe(false)
      expect(heard.filter(({ kind }) => kind === "drag")).toEqual([])

      const refused = yield* Effect.flip(board.edit([{ op: "replace", path: "/nodes/a/label", value: "Mine now" }]))
      expect(JSON.stringify(refused)).toContain("“A” is what the text says, so it can't be changed")
      yield* Effect.flip(board.edit([{ op: "remove", path: "/nodes/a" }]))
      // Marking it is not changing it.
      yield* board.edit([{ op: "replace", path: "/nodes/a/class", value: "sig-link1 made-source" }])
      expect(yield* labels).toEqual(["a:A", "b:B", "c:C"])
    })
  )

  it.effect("lets the text be changed when a beat asks for that", () =>
    Effect.gen(function* () {
      const { dragPast, order } = yield* open({ sourceEditable: true })
      yield* dragPast("nodes/a", "nodes/b")
      expect(yield* order).toEqual(["b a"])
    })
  )

  it.effect("gives the page a last say on every change", () =>
    Effect.gen(function* () {
      const asked: Array<string> = []
      const { board, dragPast, order } = yield* open({
        accept: (change) =>
          Effect.sync(() => {
            asked.push(change.by)
            return Board.rejected("Not while the tutor is speaking")
          })
      })
      yield* dragPast("nodes/b", "nodes/a")
      expect(yield* order).toEqual([])
      expect(asked.length).toBeGreaterThan(0)
      const refused = yield* Effect.flip(applyServerPatch(board, [{ op: "remove", path: "/nodes/b" }]))
      expect(refused.message).toContain("Not while the tutor is speaking")
    })
  )

  it.effect("lands the tutor's patch, on the text too, outside the learner's undo and unheard", () =>
    Effect.gen(function* () {
      const { board, heard, labels, settle } = yield* open()
      yield* board.edit([{ op: "replace", path: "/nodes/b/label", value: "Mine" }])
      yield* settle
      const before = heard.length
      expect(heard.map(({ kind }) => kind)).toEqual(["patch"])

      yield* applyServerPatch(board, [
        { op: "test", path: "/nodes/a/label", value: "A" },
        { op: "replace", path: "/nodes/a/label", value: "Virtue" }
      ])
      yield* settle
      expect(yield* labels).toEqual(["a:Virtue", "b:Mine", "c:C"])
      expect(heard).toHaveLength(before)

      yield* board.undo
      expect(yield* labels).toEqual(["a:Virtue", "b:B", "c:C"])
    })
  )

  it.effect("refuses the tutor's patch whole when it doesn't apply", () =>
    Effect.gen(function* () {
      const { board, labels } = yield* open()
      const refused = yield* Effect.flip(
        applyServerPatch(board, [
          { op: "replace", path: "/nodes/b/label", value: "Changed" },
          { op: "add", path: "/edges/-", value: { from: "ghost", to: "b" } }
        ])
      )
      expect(refused).toBeInstanceOf(DiagramRefused)
      expect(yield* labels).toEqual(["a:A", "b:B", "c:C"])
    })
  )
})

describe("makeTutorBoard", () => {
  it.live("opens a live board on a model's JSON, and refuses one it can't read", () =>
    Effect.gen(function* () {
      const board = yield* makeTutorBoard("flowchart", steps, { width: 640 })
      expect(board.diagramType).toBe("flowchart")
      const state = yield* SubscriptionRef.get(board.state)
      expect(state.look.name).toBe("tutor")
      yield* applyServerPatch(board, [{ op: "replace", path: "/nodes/b/label", value: "Changed" }])
      expect((yield* SubscriptionRef.get(board.state)).model).toMatchObject({ nodes: [{}, { label: "Changed" }, {}] })

      expect(yield* Effect.flip(makeTutorBoard("flowchart", { nodes: "none" }))).toBeInstanceOf(DiagramRefused)
    }).pipe(Effect.scoped, Effect.provide(Layers.headless))
  )

  it.live("reads a change off a board's event, the learner's and not the tutor's", () =>
    Effect.gen(function* () {
      const board = yield* makeTutorBoard("flowchart", steps)
      const state = yield* SubscriptionRef.get(board.state)
      const patch = [{ op: "replace", path: "/nodes/b/label", value: "Mine" }] as const
      const edited = (by: Board.Author): Board.Event => ({ _tag: "Edited", by, patch, version: 1, hlc: state.hlc })
      expect(extractBoardAction(edited("user"), state)).toEqual(
        Option.some({ kind: "patch", part: "nodes/b", picked: [], patch })
      )
      expect(extractBoardAction(edited("agent:tutor"), state)).toEqual(Option.none())
    }).pipe(Effect.scoped, Effect.provide(Layers.headless))
  )
})
