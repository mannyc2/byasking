import * as Native from "@effect/ui-native/Native"
import { Announce, BarPlot, Facts, LinePlot, Skeleton, Stack, Text } from "@tutor/design-system/native"
import { kitHelper } from "@tutor/design-system/native/theme"
import { Schema } from "effect"
import { keyed } from "../stage/keyed.native.ts"
import { ChoiceAnswer } from "../choice-answer/choice-answer.native.ts"
import { codeLines } from "../code-walk/code-walk.logic.ts"
import { CodeBlock } from "../code-walk/code-walk.native.ts"
import { ErrorState } from "../page/page.native.ts"
import { ArtifactBlock } from "../session-shell/beat.logic.ts"
import { stageGraph } from "../stage/parts.logic.ts"
import { PartsGraph } from "../stage/stage.native.ts"
import { phrases } from "../stage/words.native.ts"
import { artifactChoice, artifactFailed, artifactHeights, type ArtifactSceneOptions } from "./artifact-scene.logic.ts"

/** A line chart measures itself in a part that takes no key, so two on one screen each need a component around them. */
const ArtifactPlot = Native.component({
  name: "ArtifactPlot",
  props: Schema.Struct({ plot: ArtifactBlock.cases.LinePlot, height: Schema.Finite }),
  model: Schema.Null,
  message: Schema.Never
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => LinePlot(h, { ...h.props.plot, height: h.props.height })
})

const Block = <M>(h: Native.Tags<M>, o: ArtifactSceneOptions<M>, block: ArtifactBlock) => {
  const height = artifactHeights[o.size].plot
  switch (block._tag) {
    case "Prose":
      return Text(h).children(phrases(h, block.says))
    case "Quote":
      return Stack(h, { gap: 1 }).children(
        Text(h, { role: "reading" }).children(block.text),
        Text(h, { role: "small", tone: "muted" }).children(block.from)
      )
    case "Code":
      return CodeBlock(h, block.label, codeLines(block))
    case "LinePlot":
      return ArtifactPlot(kitHelper(h), { key: `${o.key}:${block.id}`, props: { plot: block, height } })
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

export const ArtifactScene = <M>(h: Native.Tags<M>, o: ArtifactSceneOptions<M>) => {
  const { artifact } = o
  const root = Stack(h, { gap: o.size === "inline" ? 4 : 6 }).key(o.key)
  switch (artifact._tag) {
    case "Loading":
      return root.children(
        keyed(`${o.key}:loading`, Announce(h, { text: `Loading ${o.label}` })),
        Skeleton(h, { height: artifactHeights[o.size].loading })
      )
    case "Failed":
      return root.children(ErrorState(h, artifactFailed(artifact.onRetry)))
    case "Ready":
    case "Answered":
      return root
        .props({ role: "group", accessibilityLabel: o.label })
        .children(artifact.artifact.blocks.map((block) => h.view.key(block.id).children(Block(h, o, block))))
  }
}
