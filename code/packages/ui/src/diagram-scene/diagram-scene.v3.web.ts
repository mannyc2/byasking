/** The two ways effect-diagram v3 shows a diagram on the stage: drawn once, or on a live board. */
import type * as Board from "@effect-diagram/board/Board"
import * as BoardView from "@effect-diagram/board/BoardView"
import * as Diagram from "@effect-diagram/core/Diagram"
import { Flowchart } from "@effect-diagram/types/types/flowchart"
import { Skeleton } from "@tutor/design-system/web"
import { DiagramSource } from "@tutor/diagram/types"
import { Effect, Result } from "effect"
import { Component } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { DiagramModel } from "../session-shell/beat.logic.ts"
import type { StageState } from "../stage/stage.logic.ts"
import { DIAGRAM_HEIGHT, diagramToFlowchartModel } from "./diagram-scene.logic.ts"
import { drawForms, Frame, pictureOf } from "./diagram-scene.picture.web.ts"
import { GraphOrWords } from "./diagram-scene.words.web.ts"

const readFlowchart = DiagramSource.match({
  Simple: (source) => Result.succeed(diagramToFlowchartModel(source)),
  Model: ({ model }) => Diagram.check(Flowchart, model),
  Mermaid: () => Result.fail("NotAFlowchart" as const)
})

/** Flowcharts come with the stage. A tutor's own nodes and edges are one, so most diagrams wait for nothing. */
const FlowchartPicture = pictureOf("FlowchartPicture", (drawing) =>
  Effect.flatMap(Effect.fromResult(readFlowchart(drawing.source)), (model) => drawForms(Flowchart, model, drawing))
)

const AnyPicture = Component.lazy("AnyDiagramPicture", () =>
  import("./diagram-scene.types.web.ts").then((module) => module.AnyPicture)
)

const isFlowchart = ({ spec }: DiagramModel): boolean =>
  spec === undefined || spec._tag === "Simple" || (spec._tag === "Model" && spec.type === "flowchart")

export interface PictureOptions {
  /** Unique in the component that draws it. */
  readonly key: string
  readonly label: string
  readonly diagram: DiagramModel
  readonly state: StageState | undefined
  readonly selectedId: string | undefined
}

/** The diagram drawn, with our own graph in its place when it can't be, or when its type can't be loaded. */
export const Picture = <M>(h: Html.H<M>, { diagram, key, label, selectedId, state }: PictureOptions) => {
  const props = {
    diagram,
    label,
    ...(selectedId === undefined ? {} : { selectedId }),
    ...(state === undefined ? {} : { state })
  }
  return isFlowchart(diagram)
    ? FlowchartPicture(h, { key, props })
    : AnyPicture(h, {
        key,
        props,
        fallback: ({ _tag }) =>
          _tag === "Failure" ? GraphOrWords(h, diagram, { ...props, key }) : Skeleton(h, { height: DIAGRAM_HEIGHT })
      })
}

export interface LiveBoardOptions<Model> {
  /** Unique in the component that draws it. */
  readonly key: string
  readonly label: string
  readonly board: Board.Board<Model> | Board.ViewAdapter<Model>
  /** What's drawn over and beside the board. Its zoom, unless the caller says otherwise. */
  readonly plugins?: ReadonlyArray<BoardView.BoardPlugin<Model>> | undefined
}

/** A board someone else owns. It lives as long as they keep it, and this only shows it. */
export const LiveBoard = <M, Model>(h: Html.H<M>, { board, key, label, plugins }: LiveBoardOptions<Model>) =>
  Frame(
    h,
    BoardView.make(board, {
      key,
      label,
      scheme: "attribute",
      plugins: plugins ?? [BoardView.plugins.zoomHud<Model>()]
    })(h)
  )
