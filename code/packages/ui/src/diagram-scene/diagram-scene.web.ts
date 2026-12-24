import type { Piece } from "../kit/kit.ts"
import type * as Board from "@effect-diagram/board/Board"
import type { BoardPlugin } from "@effect-diagram/board/BoardView"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { DiagramModel } from "../session-shell/beat.logic.ts"
import { webKit } from "../kit/kit.web.ts"
import { diagramGraph, type DiagramSceneOptions, takesPresses } from "./diagram-scene.logic.ts"
import * as views from "./diagram-scene.view.ts"
import { LiveBoard, Picture } from "./diagram-scene.v3.web.ts"
import { GraphOrWords, Outline } from "./diagram-scene.words.web.ts"

/**
 * Four ways to show the same model, the first that applies: `renderBoard`, `board`, our own graph, or effect-diagram.
 * `Model` is the live board's, and it's read off `board`.
 */
export type DiagramSceneWebOptions<M, Model = unknown> = DiagramSceneOptions<M> & {
  /** The caller draws it. */
  readonly renderBoard?: ((diagram: DiagramModel) => View.Content<M, never>) | undefined
  /** A live board to show, for a diagram the learner works on. The caller owns it, and gives it `tutorLook`. */
  readonly board?: Board.Board<Model> | Board.ViewAdapter<Model> | undefined
  /** What's drawn over and beside `board`. Its zoom when left out. */
  readonly plugins?: ReadonlyArray<BoardPlugin<Model>> | undefined
  /** `graph` is ours. It also stands in while a part takes a press or has a menu, which a drawing's parts can't. */
  readonly renderer?: "effect-diagram" | "graph" | undefined
}

/** The diagram itself, by the first way that applies. */
const Drawn = <M, Model>(h: Html.H<M>, diagram: DiagramModel, o: DiagramSceneWebOptions<M, Model>): Piece<M> => {
  const { board, key, label, plugins } = o
  if (o.renderBoard !== undefined) return h.div.class("c-diag-board").children(o.renderBoard(diagram))
  if (board !== undefined) return LiveBoard(h, { key: `${key}:board`, label, board, plugins })
  return o.renderer === "graph" || takesPresses(diagramGraph(diagram, o))
    ? GraphOrWords(h, diagram, o)
    : Picture(h, { key: `${key}:picture`, diagram, label, state: o.state, selectedId: o.selectedId })
}

export const DiagramScene = <M, Model = unknown>(h: Html.H<M>, o: DiagramSceneWebOptions<M, Model>) =>
  views.DiagramScene(webKit(h), o, {
    drawn: (diagram) => Drawn(h, diagram, o),
    outline: (lines) => Outline(h, lines)
  })
