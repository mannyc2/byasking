/** A diagram beat as a drawing: what to draw, what comes back, and the query that keeps it. */
import * as Scene from "@effect-diagram/scene/Scene"
import * as Text from "@effect-diagram/text/Text"
import { DiagramTypeName } from "@tutor/diagram/types"
import { DiagramBoard } from "@tutor/domain/beat"
import { DiagramModel } from "@tutor/ui/session-stage/logic"
import { Duration, Effect, Schema } from "effect"
import { Query } from "effect/ui"

/** One drawing of a beat's diagram: what's in it by now, and the room there is. */
export const BoardSpec = Schema.Struct({
  beat: Schema.String,
  /** Its own nodes and edges, or with a `spec` any of the 33 types, Mermaid text or a compact diagram. */
  diagram: DiagramModel,
  board: Schema.optionalKey(DiagramBoard),
  /** What carries no signal steps back, while something does. */
  dims: Schema.Boolean,
  width: Schema.Int
})
export type BoardSpec = typeof BoardSpec.Type

/** The engine couldn't hold the diagram, so the page draws it the plain way. */
export class BoardUndrawn extends Schema.TaggedError<BoardUndrawn, { readonly brand: unique symbol }>()(
  "BoardUndrawn",
  { problem: Schema.String }
) {}

/** A part of the drawing that can be pressed, and where it is on it. */
export const BoardPart = Schema.Struct({
  /** What an answer calls it: a node's own id, or in a diagram of another type its key, such as `steps/ask`. */
  id: Schema.String,
  text: Schema.String,
  place: Schema.Struct({ x: Schema.Finite, y: Schema.Finite, width: Schema.Finite, height: Schema.Finite })
})
export type BoardPart = typeof BoardPart.Type

export const Board = Schema.Struct({
  /** The beat it's of. The last drawing stays up while the next is made, and it may be another beat's. */
  beat: Schema.String,
  scene: Schema.declare(Scene.isScene),
  parts: Schema.Array(BoardPart),
  /** What was drawn, sound and checked, so it can be opened on a live board. */
  type: DiagramTypeName,
  model: Schema.Unknown
})
export type Board = typeof Board.Type

/**
 * A drawing, kept for as long as the page: the same diagram in the same room always draws the same. The engine brings
 * all 33 types with it, so it loads with the first diagram and a lesson without one never waits for it.
 */
export class DrawBoard extends Query.Service<DrawBoard>()("tutor/web/DrawBoard", {
  args: BoardSpec,
  success: Board,
  error: BoardUndrawn,
  staleTime: Duration.infinity
}) {
  static readonly layer = this.toLayer((spec) =>
    Effect.tryPromise({
      try: () => import("./drawing.ts"),
      catch: () => new BoardUndrawn({ problem: "the page couldn't load what draws it" })
    }).pipe(
      Effect.flatMap(({ draw }) => draw(spec)),
      Effect.provideService(Text.TextMetrics, Text.metricsBuiltin)
    )
  )
}
