/** Draws a diagram beat with effect-diagram, in the design system's colours, with its parts still there to press. */
import { Responsive } from "@effect-diagram/board/ui"
import * as Diagram from "@effect-diagram/core/Diagram"
import * as Look from "@effect-diagram/scene/Look"
import * as Scene from "@effect-diagram/scene/Scene"
import * as Text from "@effect-diagram/text/Text"
import { drawable } from "@effect-diagram/types/types/flowchart/draw"
import type { Flowchart } from "@effect-diagram/types/types/flowchart/model"
import { DiagramBoard } from "@tutor/domain/beat"
import { hasSignal, type Signal, signalHue } from "@tutor/design-system/options"
import { Row, Stack } from "@tutor/design-system/web"
import { DiagramModel, edgeId, type StageContext, stageView } from "@tutor/ui/session-stage/logic"
import { ItemMenu } from "@tutor/ui/web"
import { Duration, Effect, Schema } from "effect"
import { Query, type View } from "effect/ui"
import type { Html } from "effect/ui/html"

/** One drawing of a beat's diagram: what's in it by now, and the room there is. */
export const BoardSpec = Schema.Struct({
  beat: Schema.String,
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

const SceneSchema = Schema.declare(Scene.isScene)
export const Board = Schema.Struct({
  /** The beat it's of. The last drawing stays up while the next is made, and it may be another beat's. */
  beat: Schema.String,
  scene: SceneSchema
})
export type Board = typeof Board.Type

/** The design system's colours by their variables, so a drawing follows the theme without being drawn again. */
const look = Look.merge(Look.standard, {
  name: "tutor",
  light: {
    canvas: "var(--n-surface)",
    surface: "var(--n-surface)",
    subtle: "var(--n-sunken)",
    border: "var(--n-line-strong)",
    edge: "var(--n-text-quiet)",
    strong: "var(--n-text)",
    text: "var(--n-text)",
    text2: "var(--n-text-quiet)"
  }
})

const DIMMED = 0.35

/** A marked part takes its signal's hue, and one the learner added is dashed and never filled (decisions 19 and 23). */
const signalStyle = (signal: Signal | undefined): Look.Style | undefined => {
  const hue = signalHue(signal)
  if (hue === undefined) return undefined
  const stroke = `var(--sig-${hue}-line)`
  return hue === "own"
    ? { stroke, strokeWidth: 2, dash: [6, 4] }
    : { stroke, strokeWidth: 2, fill: `var(--sig-${hue}-fill)` }
}

const rulesFor = ({ diagram: { edges, nodes, signals }, dims }: BoardSpec): ReadonlyArray<Look.Rule> => {
  const parts = [
    ...nodes.map(({ id, madeBy }) => ({
      collection: "nodes",
      key: id,
      signal: madeBy === "learner" ? { state: "own" as const } : signals[id]
    })),
    ...edges.map((edge) => ({ collection: "edges", key: `${edge.from}->${edge.to}`, signal: signals[edgeId(edge)] }))
  ]
  const focused = dims && hasSignal(parts)
  return parts.flatMap(({ collection, key, signal }) => {
    const set = signalStyle(signal) ?? (focused ? { opacity: DIMMED } : undefined)
    if (set === undefined) return []
    // A line has no inside to fill.
    const { fill: _, ...line } = set
    return [Look.rule({ collection, ids: [key] }, collection === "edges" ? line : set)]
  })
}

/** Top to bottom, and so on, as a flowchart says it. */
const directions = { down: "TB", up: "BT", right: "LR", left: "RL" } as const

const modelOf = (spec: BoardSpec): Flowchart => {
  const { board, diagram } = spec
  const groups = board?.groups ?? []
  return {
    title: diagram.label,
    layout: { direction: directions[board?.direction ?? "down"] },
    look: { rules: rulesFor(spec) },
    nodes: diagram.nodes.map(({ id, text }) => {
      const shape = board?.shapes?.[id]
      const group = groups.find(({ nodes }) => nodes.some((node) => node === id))
      return {
        id,
        label: text,
        ...(shape === undefined ? {} : { shape }),
        ...(group === undefined ? {} : { group: group.id })
      }
    }),
    edges: diagram.edges.map(({ against, from, to }) => ({
      from,
      to,
      ...(against === true ? { head: "cross" as const } : {})
    })),
    groups: groups.map(({ id, label }) => ({ id, label }))
  }
}

export const draw = (spec: BoardSpec): Effect.Effect<Board, BoardUndrawn, Text.TextMetrics> =>
  Diagram.draw(drawable, modelOf(spec), { look, width: spec.width }).pipe(
    Effect.mapError(({ message }) => new BoardUndrawn({ problem: message })),
    Effect.flatMap(({ problems, scene }) => {
      const broken = problems.find(({ severity }) => severity === "error")
      return broken === undefined
        ? Effect.succeed({ beat: spec.beat, scene })
        : Effect.fail(new BoardUndrawn({ problem: broken.message }))
    })
  )

/** A drawing, kept for as long as the page: the same diagram in the same room always draws the same. */
export class DrawBoard extends Query.Service<DrawBoard>()("tutor/web/DrawBoard", {
  args: BoardSpec,
  success: Board,
  error: BoardUndrawn,
  staleTime: Duration.infinity
}) {
  static readonly layer = this.toLayer((spec) =>
    Effect.provideService(draw(spec), Text.TextMetrics, Text.metricsBuiltin)
  )
}

interface BoardOptions<M> extends StageContext<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly board: Board
  /** What's drawn, which is what can be pressed. */
  readonly diagram: DiagramModel
}

/** Where a part sits, as shares of the drawing, so it stays over the part at any size. */
const placeOf = (scene: Scene.Scene, id: string) => {
  const { height, width, x, y } = Scene.boundsOf(scene, [`nodes/${id}`])
  const share = (part: number, whole: number) => `${((part / whole) * 100).toFixed(3)}%`
  return {
    position: "absolute" as const,
    left: share(x, scene.width),
    top: share(y, scene.height),
    width: share(width, scene.width),
    height: share(height, scene.height),
    borderRadius: "var(--r-2)"
  }
}

/**
 * The drawing, and while an answer is wanted a button over each of its parts. A part's menu has no room on the drawing,
 * so it comes under it for the part that's picked.
 */
export const BoardView = <M>(
  h: Html.H<M>,
  { board: { scene }, diagram, key, ...stage }: BoardOptions<M>
): View.Content<M, never> => {
  const view = stageView(key, stage, [])
  const parts = diagram.nodes.map((node) => view.part(node))
  const picked = parts.find(({ node }) => node.selected === true)
  const ring = { boxShadow: "0 0 0 3px var(--n-surface), 0 0 0 5px var(--n-text)" }
  return Stack(h, { gap: 3 }).children(
    h.div
      .key(`${key}:board`)
      // The drawing takes the width it's given and has none of its own, so this has to give it one.
      .style({
        position: "relative",
        width: "100%",
        maxWidth: `${scene.width * scene.fit.scale}px`,
        margin: "0 auto"
      })
      .children(
        Responsive(h, [{ from: 0, scene }], { label: diagram.label }),
        parts.map(({ id, node }) =>
          node.onPress === undefined
            ? node.selected === true && h.div.key(id).style({ ...placeOf(scene, id), ...ring })
            : h.button
                .key(id)
                .attrs({
                  type: "button",
                  "aria-label": node.label,
                  "aria-pressed": node.selected === true ? "true" : "false"
                })
                .style({
                  ...placeOf(scene, id),
                  ...(node.selected === true ? ring : {}),
                  background: "none",
                  border: "0",
                  padding: "0",
                  cursor: "pointer"
                })
                .on("click", node.onPress)
        )
      ),
    picked?.menu !== undefined &&
      ItemMenu(h, picked.menu, Row(h, { justify: "center" }).children(picked.menu.name)).key(`${key}:picked`)
  )
}
