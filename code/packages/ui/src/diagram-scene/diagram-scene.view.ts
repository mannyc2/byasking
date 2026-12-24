import { space } from "@tutor/design-system/tokens"
import type { Content, Kit, Piece } from "../kit/kit.ts"
import {
  DIAGRAM_FAILED,
  DIAGRAM_HEIGHT,
  diagramFailureSummary,
  diagramGraph,
  diagramOutline,
  type DiagramSceneOptions,
  outlineDisclosure,
  type OutlineLine,
  problemLines
} from "./diagram-scene.logic.ts"
import type { DiagramModel } from "../session-shell/beat.logic.ts"

/** The diagram in words, with what's inside a thing set in under it. */
const Outline = <M>(Ui: Kit<M>, lines: ReadonlyArray<OutlineLine>): Piece<M> => {
  const native = Ui.surface === "native"
  const list = Ui.Stack({ gap: native ? 1 : 0 })
  return (native ? Ui.named(list, "list") : list).children(
    lines.map(({ text, under }, i) =>
      Ui.Stack({ gap: native ? 1 : 0 })
        .key(`line-${i}`)
        .children(
          Ui.Text().children(text),
          under.length > 0 &&
            Ui.Block({ native: { marginLeft: space[5] }, tui: { paddingLeft: 2 } }).children(Outline(Ui, under))
        )
    )
  )
}

/** The web's own parts: every type of diagram drawn, and its outline as a list. */
export interface DiagramParts<M> {
  readonly drawn: (diagram: DiagramModel) => Content<M>
  readonly outline: (lines: ReadonlyArray<OutlineLine>) => Content<M>
}

/** A diagram as a graph, with its outline to open. One that failed its check is in words, with the problems. */
export const DiagramScene = <M>(Ui: Kit<M>, o: DiagramSceneOptions<M>, web?: DiagramParts<M>) => {
  const { diagram: state } = o
  const tui = Ui.surface === "tui"
  const stack = Ui.Stack({ gap: 4 }).key(o.key)
  const root = tui ? Ui.named(stack, "group", o.label) : stack
  if (state._tag === "Loading") return Ui.loadingIn(root, { key: o.key, label: o.label, height: DIAGRAM_HEIGHT })
  const { diagram } = state
  const lines = diagramOutline(diagram)
  const outline = web === undefined ? Outline(Ui, lines) : web.outline(lines)
  const failed = Ui.Text({ tone: "quiet" }).children(DIAGRAM_FAILED)
  if (state._tag === "CheckFailed") {
    const problems = problemLines(diagram)
    return Ui.described(Ui.named(root, "group", o.label), diagramFailureSummary(state)).children(
      failed,
      problems.length > 0 &&
        Ui.Stack({ gap: tui ? 0 : 1 }).children(
          problems.map((problem, i) => Ui.Text({ role: "small", tone: "muted" }).key(`problem-${i}`).children(problem))
        ),
      outline
    )
  }
  // Only nodes and edges are drawn outside a browser. A diagram of another type is in words until it has a drawing.
  if (web === undefined && diagram.nodes.length === 0) return root.children(failed, outline)
  return root.children(
    web === undefined ? Ui.PartsGraph(diagramGraph(diagram, o)) : web.drawn(diagram),
    Ui.Disclosure(outlineDisclosure(o), outline)
  )
}
