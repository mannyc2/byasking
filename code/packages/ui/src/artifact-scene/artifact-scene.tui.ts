import type { OpenTui } from "@effect/ui-opentui"
import { BarPlot, Facts, LinePlot, Skeleton, Stack, Text } from "@tutor/design-system/tui"
import { ChoiceAnswer } from "../choice-answer/choice-answer.tui.ts"
import { codeLines } from "../code-walk/code-walk.logic.ts"
import { CodeBlock } from "../code-walk/code-walk.tui.ts"
import { ErrorState } from "../page/page.tui.ts"
import type { ArtifactBlock } from "../session-shell/beat.logic.ts"
import { stageGraph } from "../stage/parts.logic.ts"
import { PartsGraph } from "../stage/stage.tui.ts"
import { phrases } from "../stage/words.tui.ts"
import { artifactChoice, artifactFailed, artifactHeights, type ArtifactSceneOptions } from "./artifact-scene.logic.ts"

const Block = <M>(h: OpenTui.Tags<M>, o: ArtifactSceneOptions<M>, block: ArtifactBlock) => {
  const height = artifactHeights[o.size].plot
  switch (block._tag) {
    case "Prose":
      return Text(h).children(phrases(h, block.says))
    case "Quote":
      return Stack(h).children(
        Text(h, { role: "reading" }).children(block.text),
        Text(h, { tone: "muted" }).children(block.from)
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

export const ArtifactScene = <M>(h: OpenTui.Tags<M>, o: ArtifactSceneOptions<M>) => {
  const { artifact } = o
  const root = Stack(h, { gap: 4 }).key(o.key).attr("aria-label", o.label)
  switch (artifact._tag) {
    case "Loading":
      return root.children(
        Text(h, { tone: "muted" }).children(`Loading ${o.label}`),
        Skeleton(h, { height: artifactHeights[o.size].loading })
      )
    case "Failed":
      return root.children(ErrorState(h, artifactFailed(artifact.onRetry)))
    case "Ready":
    case "Answered":
      return root.children(artifact.artifact.blocks.map((block) => h.box.key(block.id).children(Block(h, o, block))))
  }
}
