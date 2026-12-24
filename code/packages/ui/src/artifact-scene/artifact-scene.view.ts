import { codeLines } from "../code-walk/code-walk.logic.ts"
import type { Kit, LinkKit, Piece } from "../kit/kit.ts"
import type { ArtifactBlock } from "../session-shell/beat.logic.ts"
import { stageGraph } from "../stage/parts.logic.ts"
import { artifactChoice, artifactFailed, artifactHeights, type ArtifactSceneOptions } from "./artifact-scene.logic.ts"

type LineBlock = Extract<ArtifactBlock, { readonly _tag: "LinePlot" }>
type DrawLine<M> = (block: LineBlock, height: number) => Piece<M>

const Block = <M>(Ui: Kit<M>, o: ArtifactSceneOptions<M>, block: ArtifactBlock, line: DrawLine<M>) => {
  const height = artifactHeights[o.size].plot
  switch (block._tag) {
    case "Prose":
      return Ui.look(Ui.Text(), { web: "c-art-words" }).children(Ui.phrases(block.says))
    case "Quote":
      return Ui.Quote({ words: block.text, from: block.from, kind: "c-quote" })
    case "Code":
      return Ui.CodeBlock(block.label, codeLines(block))
    case "LinePlot":
      return line(block, height)
    case "BarPlot":
      return Ui.BarPlot({ ...block, height })
    case "Graph":
      return Ui.PartsGraph(stageGraph(block.label, block.nodes, block.edges, { ...o, key: `${o.key}:${block.id}` }))
    case "Facts":
      return Ui.Facts({ layout: "columns" }, block.facts)
    case "Choice":
      return Ui.ChoiceAnswer(artifactChoice(block, o))
  }
}

export const ArtifactScene = <M>(
  Ui: LinkKit<M>,
  o: ArtifactSceneOptions<M>,
  line: DrawLine<M> = (block, height) => Ui.LinePlot({ ...block, height })
) => {
  const { artifact } = o
  const box = Ui.Stack({ gap: o.size === "inline" || Ui.surface === "tui" ? 4 : 6 }).key(o.key)
  // The web and a phone name what stands in for it instead.
  const root = Ui.surface === "tui" ? Ui.named(box, "group", o.label) : box
  switch (artifact._tag) {
    case "Loading":
      return Ui.loadingIn(root, { key: o.key, label: o.label, height: artifactHeights[o.size].loading })
    case "Failed":
      return root.children(Ui.ErrorState(artifactFailed(artifact.onRetry)))
    case "Ready":
    case "Answered":
      return Ui.named(root, "group", o.label).children(
        artifact.artifact.blocks.map((block) =>
          Ui.Block({})
            .key(block.id)
            .children(Block(Ui, o, block, line))
        )
      )
  }
}
