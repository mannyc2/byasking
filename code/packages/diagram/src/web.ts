/**
 * The web's views of a diagram, and the only module here that draws in a page. Import it as `@tutor/diagram/web`; the
 * barrel leaves it out, so a server or a logic module never pulls in a browser's view.
 */
import type * as Board from "@effect-diagram/board/Board"
import * as BoardView from "@effect-diagram/board/BoardView"
import { DiagramView, Figure, Responsive } from "@effect-diagram/board/ui"
import type * as Look from "@effect-diagram/scene/Look"
import type * as Scene from "@effect-diagram/scene/Scene"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { DiagramForm } from "./engine.ts"

interface ViewOptions {
  /** Which theme it takes: the page's own `data-theme` unless given. */
  readonly scheme?: Look.Scheme | undefined
  /** What a screen reader calls it. The diagram's title unless given. */
  readonly label?: string | undefined
}

/** Draws a scene as a PNG: `Png.write` with the page's own rasterizer and fonts. */
export type PngWriter = Parameters<typeof BoardView.plugins.copy>[0]

/**
 * The engine rings what is picked with dashes, and draws its minimap and guides in a blue of its own. Dashed means the
 * learner's own here and only that, picked is a solid 2 px ink ring, and hue is for signals (decisions 18 and 19).
 */
const inkChrome: BoardView.BoardPlugin<unknown> = {
  id: "inkChrome",
  overlay: (h) =>
    h
      .el("style")
      .children(
        `.ed-plane>rect[style*="stroke-dasharray"]{stroke-dasharray:none!important}` +
          `.ed-overlay{--ed-accent:var(--n-action,currentColor)}`
      )
}

/** One plugin for a writer, however often the view is drawn: a new one would start the board's keys over. */
const copies = new WeakMap<PngWriter, BoardView.BoardPlugin<unknown>>()
const copyWith = (png: PngWriter): BoardView.BoardPlugin<unknown> => {
  const plugin = copies.get(png) ?? BoardView.plugins.copy<unknown>(png)
  copies.set(png, plugin)
  return plugin
}

export interface TutorBoardViewOptions extends ViewOptions {
  readonly board: Board.Board<unknown>
  /** Tells two boards in one view apart. A new key starts the view over. */
  readonly key?: string | undefined
  /** The zoom level with its buttons. */
  readonly zoomHud?: boolean | undefined
  /** A small drawing of the whole, with the part in view framed on it. */
  readonly minimap?: boolean | undefined
  /** Lines that show what a dragged part lines up with. */
  readonly snapGuides?: boolean | undefined
  /** Copies the drawing as a PNG with the copy keys, drawn by this. Keep it outside the view. */
  readonly copy?: PngWriter | undefined
  /** A page's own plugins, after these. Make each once, outside the view. */
  readonly plugins?: ReadonlyArray<BoardView.BoardPlugin<unknown>> | undefined
}

/** A live board: pressed, dragged and zoomed by pointer, touch or keys. */
export const TutorBoardView = <Msg>(
  h: Html.H<Msg>,
  { board, copy, key, label, minimap, plugins = [], scheme = "attribute", snapGuides, zoomHud }: TutorBoardViewOptions
): View.Content<Msg> =>
  BoardView.make(board, {
    key,
    scheme,
    label,
    plugins: [
      inkChrome,
      ...(zoomHud === true ? [BoardView.plugins.zoomHud<unknown>()] : []),
      ...(minimap === true ? [BoardView.plugins.minimap<unknown>()] : []),
      ...(snapGuides === true ? [BoardView.plugins.snapGuides<unknown>()] : []),
      ...(copy === undefined ? [] : [copyWith(copy)]),
      ...plugins
    ]
  })(h)

export interface TutorDiagramViewOptions extends ViewOptions {
  readonly scene: Scene.Scene
  /** A state for each mark by its id, written as `data-state` for a page's own styles. */
  readonly state?: ReadonlyMap<string, string> | undefined
}

/** One drawing that stays still: a step of a story, or a diagram to read. */
export const TutorDiagramView = <Msg>(
  h: Html.H<Msg>,
  { label, scene, scheme = "attribute", state }: TutorDiagramViewOptions
): View.Content<Msg> => DiagramView(h, scene, { label, scheme, state })

export interface TutorResponsiveFigureOptions extends ViewOptions {
  /** What `drawDiagramResponsive` draws. */
  readonly forms: ReadonlyArray<DiagramForm>
  /** Moves from one form to the next as its box resizes. Needs the page's script; without this it needs none. */
  readonly animate?: boolean | undefined
  /** Cuts instead of moving. The platform's own preference unless given. */
  readonly reduced?: boolean | undefined
  /** Tells two animated figures in one view apart. */
  readonly key?: string | undefined
}

/** A diagram that takes the form that fits its box, whatever the page around it does. */
export const TutorResponsiveFigure = <Msg>(
  h: Html.H<Msg>,
  { animate = false, forms, key, label, reduced, scheme = "attribute" }: TutorResponsiveFigureOptions
): View.Content<Msg> => (animate ? Figure(h, forms, { scheme, reduced, key }) : Responsive(h, forms, { label, scheme }))
