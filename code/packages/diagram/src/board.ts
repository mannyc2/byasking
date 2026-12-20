/**
 * A live diagram with no page: a learner presses, drags and undoes on it, the tutor's patches land on it, and what the
 * learner did comes out as `TutorBoardAction`s a beat can record. Any host can drive it, a browser's view or a test.
 */
import * as Board from "@effect-diagram/board/Board"
import * as Diagram from "@effect-diagram/core/Diagram"
import * as Part from "@effect-diagram/doc/Part"
import type { TextMetrics } from "@effect-diagram/text/Text"
import { Effect, Option, Ref, type Scope, Stream, SubscriptionRef } from "effect"
import {
  decodeModel,
  type DiagramDrawOptions,
  diagramTypeNamed,
  encodeModel,
  enginePatchFor,
  resolveDiagramType
} from "./engine.ts"
import { tutorLook } from "./look.ts"
import { partWords } from "./outline.ts"
import { fromEnginePatch } from "./patch.ts"
import { type DiagramRefused, refusedBy } from "./problem.ts"
import { sourceRefusal } from "./source.ts"
import type { DiagramPatch, DiagramTypeName, TutorBoardAction } from "./types.ts"

type BoardState = Board.State<unknown>

export interface TutorBoardOptions extends DiagramDrawOptions {
  /** Lets the learner change what the text says. They can't unless this is true. */
  readonly sourceEditable?: boolean | undefined
  /** A last say on each change, the tutor's too: `Board.accepted`, or `Board.rejected` with a reason to show. */
  readonly accept?: ((change: Board.Change<unknown>) => Effect.Effect<Board.AcceptResult>) | undefined
  /** What a plain wheel does. The page keeps it to scroll unless given. */
  readonly wheelBehavior?: "zoom" | "pan" | "none" | undefined
  /** Whether a press picks a part that doesn't move too. It does unless this is false. */
  readonly pin?: boolean | undefined
  /** How many of the learner's steps can be undone. */
  readonly history?: number | undefined
}

/** A board that knows its type and tells what the learner does on it. Its model is the engine's, decoded. */
export interface TutorBoard extends Board.Board<unknown> {
  readonly diagramType: DiagramTypeName
  /** What the learner does from when it is read; never what the tutor's patches do. Ends as the board closes. */
  readonly actions: Stream.Stream<TutorBoardAction>
}

const byTutor = (by: Board.Author): boolean => by.startsWith("agent:")

/** The first part a patch names, by its key; an empty string when it changes the diagram as a whole. */
const partOf = ({ model, scene }: BoardState, patch: DiagramPatch): string =>
  Option.match(diagramTypeNamed(scene.type), {
    onNone: () => "",
    onSome: (type) => {
      const named = patch.flatMap(({ path }) => Option.toArray(Part.fromPointer(resolveDiagramType(type))(model, path)))
      return named[0] === undefined ? "" : Part.key(named[0])
    }
  })

/**
 * What a board's event says the learner did, given the board as it stood when the change was made: a drop when a part
 * was in hand, with the words the board said for it, else an edit. None for the tutor's own changes, and for events
 * that change nothing.
 */
export const extractBoardAction = (event: Board.Event, state: BoardState): Option.Option<TutorBoardAction> => {
  if (event._tag !== "Edited" || byTutor(event.by)) return Option.none()
  const patch = fromEnginePatch(event.patch)
  const { interaction, selection: picked } = state
  if (interaction._tag !== "Dragging") {
    return Option.some({ kind: "patch", part: partOf(state, patch), picked, patch })
  }
  return Option.some({
    kind: "drag",
    part: interaction.part,
    picked,
    patch,
    ...Option.match(interaction.preview.choice, { onNone: () => ({}), onSome: ({ label }) => ({ label }) })
  })
}

const samePicks = (a: ReadonlyArray<string>, b: ReadonlyArray<string>): boolean =>
  a.length === b.length && a.every((part, i) => part === b[i])

/** Every event the learner's hand or the keys made, told apart: a press answers, while the keys only walk past. */
type Hand = "pointer" | "keys"

/**
 * A board's options and what makes a board of them a `TutorBoard`, for a harness that makes its own board
 * (`TestSession`, `Board.makeRecorded`). A page wants `makeTutorBoard`.
 */
export const tutorBoardOptions = (
  type: DiagramTypeName,
  model: unknown,
  {
    accept,
    history,
    look = tutorLook,
    pin = true,
    sourceEditable = false,
    wheelBehavior,
    width
  }: TutorBoardOptions = {}
): Effect.Effect<{
  readonly options: Board.Options<unknown>
  readonly attach: (board: Board.Board<unknown>) => Effect.Effect<TutorBoard>
}> =>
  Effect.gen(function* () {
    const diagram = resolveDiagramType(type)
    const attached = yield* Ref.make(Option.none<Board.Board<unknown>>())
    // The board as it stood when each change was asked for, kept as long as the change's patch is: by the time its
    // event is read, the part it dropped is out of hand.
    const asked = new WeakMap<object, BoardState>()
    let hand: Hand = "pointer"
    const running = {
      id: "hand",
      path: [],
      step: (input: Board.Input) => {
        if (input._tag === "Key") hand = "keys"
        else if (input._tag === "Down") hand = "pointer"
        return running
      }
    }
    const vetted = (change: Board.Change<unknown>) =>
      Effect.gen(function* () {
        const board = yield* Ref.get(attached)
        const state = Option.isSome(board) ? yield* SubscriptionRef.get(board.value.state) : undefined
        if (state !== undefined) asked.set(change.patch, state)
        if (change.target === "model" && !byTutor(change.by) && !sourceEditable) {
          const held = state?.interaction._tag === "Dragging" ? state.interaction.part : undefined
          const before = encodeModel(type, state?.model ?? model)
          const refusal = sourceRefusal(diagram, before, encodeModel(type, change.next), held)
          if (refusal !== undefined) return Board.rejected(refusal)
        }
        return accept === undefined ? Board.accepted : yield* accept(change)
      })

    const pickedOf = (was: ReadonlyArray<string>, { model: now, selection }: BoardState): TutorBoardAction => {
      const part = selection[0] ?? was[0] ?? ""
      const pressed = hand === "pointer" && selection.length === 1
      return { kind: pressed ? "press" : "select", part, picked: selection, label: partWords(diagram, now, part) }
    }
    const actionsOf = (board: Board.Board<unknown>): Stream.Stream<TutorBoardAction> => {
      const picks = SubscriptionRef.changes(board.state).pipe(
        Stream.mapAccum(
          (): ReadonlyArray<string> | undefined => undefined,
          (was, state) => [
            state.selection,
            was === undefined || samePicks(was, state.selection) ? [] : [pickedOf(was, state)]
          ]
        )
      )
      const edits = board.events.pipe(
        Stream.mapEffect((event) =>
          Effect.map(SubscriptionRef.get(board.state), (now) =>
            Option.toArray(extractBoardAction(event, event._tag === "Edited" ? (asked.get(event.patch) ?? now) : now))
          )
        ),
        Stream.flattenIterable
      )
      return Stream.merge(picks, edits, { haltStrategy: "right" })
    }
    return {
      options: {
        target: Diagram.dragTarget(diagram, { look }),
        look,
        pin,
        accept: vetted,
        tools: [{ id: "hand", start: () => running }],
        camera: { wheelBehavior },
        width,
        history
      },
      attach: (board) =>
        Effect.as(
          Ref.set(attached, Option.some(board)),
          Object.assign(board, { diagramType: type, actions: actionsOf(board) })
        )
    }
  })

/**
 * A live board for a model's JSON, for as long as the scope lasts: parts press, drag, move by the keys, undo and redo
 * in the tutor's look. What the text says stays as it is unless `sourceEditable`.
 */
export const makeTutorBoard = (
  type: DiagramTypeName,
  model: unknown,
  options?: TutorBoardOptions
): Effect.Effect<TutorBoard, DiagramRefused, Scope.Scope | TextMetrics> =>
  Effect.gen(function* () {
    const decoded = yield* Effect.fromResult(decodeModel(type, model))
    const made = yield* tutorBoardOptions(type, decoded, options)
    return yield* made.attach(yield* Board.make(resolveDiagramType(type), decoded, made.options))
  })

/** Everything the learner does on a board, as a beat records it. */
export const boardActionStream = (board: TutorBoard): Stream.Stream<TutorBoardAction> => board.actions

/**
 * Lands the tutor's patch, one a `DiagramPatched` event or the agent's `patch_diagram` brings, and gives the board's
 * new version. It is not the learner's, so it makes no undo step and no action, and a part in hand stays in hand.
 */
export const applyServerPatch = (board: TutorBoard, patch: DiagramPatch): Effect.Effect<number, DiagramRefused> =>
  Effect.gen(function* () {
    const { model } = yield* SubscriptionRef.get(board.state)
    const ops = yield* Effect.fromResult(enginePatchFor(board.diagramType, model, patch))
    const landed = Board.batch(board, board.edit(ops, { by: "agent:tutor" }), { history: "ignore" })
    return yield* Effect.mapError(landed, refusedBy(board.diagramType))
  })
