/** A diagram without effect-diagram: our own graph of it, and the same in words. */
import { Stack, Text } from "@tutor/design-system/web"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { DiagramModel } from "../session-shell/beat.logic.ts"
import type { StageContext } from "../stage/stage.logic.ts"
import { PartsGraph } from "../stage/stage.web.ts"
import { DIAGRAM_FAILED, diagramGraph, diagramOutline, type OutlineLine } from "./diagram-scene.logic.ts"

export const Outline = <M>(h: Html.H<M>, lines: ReadonlyArray<OutlineLine>): View.Content<M, never> =>
  h.ul
    .class("c-diag-outline")
    .children(
      lines.map(({ text, under }, i) =>
        h.li.key(`line-${i}`).children(h.span.children(text), under.length > 0 && Outline(h, under))
      )
    )

/** Our graph. A diagram of another type may come without nodes of ours, and then its words take the graph's place. */
export const GraphOrWords = <M>(
  h: Html.H<M>,
  diagram: DiagramModel,
  stage: StageContext<M> & { readonly key: string }
): View.Content<M, never> =>
  diagram.nodes.length > 0
    ? PartsGraph(h, diagramGraph(diagram, stage))
    : Stack(h, { gap: 4 }).children(
        Text(h, { tone: "quiet" }).children(DIAGRAM_FAILED),
        Outline(h, diagramOutline(diagram))
      )
