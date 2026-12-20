import { BarPlot, Facts, LinePlot, ScreenReaderOnly, Skeleton, stack, Stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { ChoiceAnswer } from "../choice-answer/choice-answer.web.ts"
import { codeLines } from "../code-walk/code-walk.logic.ts"
import { CodeBlock } from "../code-walk/code-walk.web.ts"
import { ErrorState } from "../page/page.web.ts"
import type { ArtifactBlock } from "../session-shell/beat.logic.ts"
import { stageGraph } from "../stage/parts.logic.ts"
import { PartsGraph } from "../stage/stage.web.ts"
import { phrases } from "../stage/words.web.ts"
import { artifactChoice, artifactFailed, artifactHeights, type ArtifactSceneOptions } from "./artifact-scene.logic.ts"

const Block = <M>(h: Html.H<M>, o: ArtifactSceneOptions<M>, block: ArtifactBlock) => {
  const height = artifactHeights[o.size].plot
  switch (block._tag) {
    case "Prose":
      return Text(h).class("c-art-words").children(phrases(h, block.says))
    case "Quote":
      return stack(h.figure.class("c-quote"), { gap: 1 }).children(
        h.blockquote.children(Text(h, { role: "reading" }).children(block.text)),
        h.figcaption.children(Text(h, { role: "small", tone: "muted" }).children(block.from))
      )
    case "Code":
      return CodeBlock(h, block.label, codeLines(block))
    case "LinePlot":
      return LinePlot(h, { ...block, height })
    case "BarPlot":
      return BarPlot(h, { ...block, height })
    case "Graph":
      return PartsGraph(h, stageGraph(block.label, block.nodes, block.edges, { ...o, key: `${o.key}:${block.id}` }))
    case "Facts":
      return Facts(h, { layout: "columns" }, block.facts)
    case "Choice":
      return ChoiceAnswer(h, artifactChoice(block, o))
  }
}

export const ArtifactScene = <M>(h: Html.H<M>, o: ArtifactSceneOptions<M>) => {
  const { artifact } = o
  const root = Stack(h, { gap: o.size === "inline" ? 4 : 6 }).key(o.key)
  switch (artifact._tag) {
    case "Loading":
      return root
        .attr("role", "status")
        .children(
          ScreenReaderOnly(h).children(`Loading ${o.label}`),
          Skeleton(h, { height: artifactHeights[o.size].loading })
        )
    case "Failed":
      return root.children(ErrorState(h, artifactFailed(artifact.onRetry)))
    case "Ready":
    case "Answered":
      return root
        .attrs({ role: "group", "aria-label": o.label })
        .children(artifact.artifact.blocks.map((block) => h.div.key(block.id).children(Block(h, o, block))))
  }
}
