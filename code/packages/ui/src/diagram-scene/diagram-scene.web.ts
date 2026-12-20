import { Disclosure, ScreenReaderOnly, Skeleton, Stack, Text } from "@tutor/design-system/web"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { DiagramModel } from "../session-shell/beat.logic.ts"
import { PartsGraph } from "../stage/stage.web.ts"
import {
  DIAGRAM_FAILED,
  DIAGRAM_HEIGHT,
  diagramGraph,
  diagramOutline,
  type DiagramSceneOptions,
  outlineDisclosure,
  type OutlineLine
} from "./diagram-scene.logic.ts"

/** The web can plug in a board that lays out larger diagrams. It draws the same model. */
export type DiagramSceneWebOptions<M> = DiagramSceneOptions<M> & {
  readonly renderBoard?: ((diagram: DiagramModel) => View.Content<M, never>) | undefined
}

const Outline = <M>(h: Html.H<M>, lines: ReadonlyArray<OutlineLine>): View.Content<M, never> =>
  h.ul
    .class("c-diag-outline")
    .children(
      lines.map(({ text, under }, i) =>
        h.li.key(`line-${i}`).children(h.span.children(text), under.length > 0 && Outline(h, under))
      )
    )

export const DiagramScene = <M>(h: Html.H<M>, o: DiagramSceneWebOptions<M>) => {
  const { diagram: state } = o
  const root = Stack(h, { gap: 4 }).key(o.key)
  switch (state._tag) {
    case "Loading":
      return root
        .attr("role", "status")
        .children(ScreenReaderOnly(h).children(`Loading ${o.label}`), Skeleton(h, { height: DIAGRAM_HEIGHT }))
    case "CheckFailed":
      return root
        .attrs({ role: "group", "aria-label": o.label })
        .children(Text(h, { tone: "quiet" }).children(DIAGRAM_FAILED), Outline(h, diagramOutline(state.diagram)))
    case "Ready":
      return root.children(
        o.renderBoard === undefined
          ? PartsGraph(h, diagramGraph(state.diagram, o))
          : h.div.class("c-diag-board").children(o.renderBoard(state.diagram)),
        Disclosure(h, outlineDisclosure(o), Outline(h, diagramOutline(state.diagram)))
      )
  }
}
