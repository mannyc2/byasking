import type { OpenTui } from "@effect/ui-opentui"
import { Disclosure, Skeleton, Stack, Text } from "@tutor/design-system/tui"
import { PartsGraph } from "../stage/stage.tui.ts"
import {
  DIAGRAM_FAILED,
  DIAGRAM_HEIGHT,
  diagramGraph,
  diagramOutline,
  type DiagramSceneOptions,
  outlineDisclosure,
  type OutlineLine,
  problemLines
} from "./diagram-scene.logic.ts"

/** The diagram in words, with what's inside a thing set in under it. */
const Outline = <M>(h: OpenTui.Tags<M>, lines: ReadonlyArray<OutlineLine>): OpenTui.NoTextInput<M, never> =>
  Stack(h).children(
    lines.map(({ text, under }, i) =>
      Stack(h)
        .key(`line-${i}`)
        .children(
          Text(h).children(text),
          under.length > 0 && h.box.style({ paddingLeft: 2 }).children(Outline(h, under))
        )
    )
  )

/** A diagram as its own graph, with its outline to open. One that failed its check is in words, with the problems. */
export const DiagramScene = <M>(h: OpenTui.Tags<M>, o: DiagramSceneOptions<M>) => {
  const { diagram: state } = o
  const root = Stack(h, { gap: 4 }).key(o.key).attr("aria-label", o.label)
  switch (state._tag) {
    case "Loading":
      return root.children(
        Text(h, { tone: "muted" }).children(`Loading ${o.label}`),
        Skeleton(h, { height: DIAGRAM_HEIGHT })
      )
    case "CheckFailed": {
      const problems = problemLines(state.diagram)
      return root.children(
        Text(h, { tone: "quiet" }).children(DIAGRAM_FAILED),
        problems.length > 0 &&
          Stack(h).children(
            problems.map((problem, i) => Text(h, { tone: "muted" }).key(`problem-${i}`).children(problem))
          ),
        Outline(h, diagramOutline(state.diagram))
      )
    }
    case "Ready": {
      const outline = Outline(h, diagramOutline(state.diagram))
      // Only nodes and edges have a terminal drawing. A diagram of another type is in words.
      return state.diagram.nodes.length === 0
        ? root.children(Text(h, { tone: "quiet" }).children(DIAGRAM_FAILED), outline)
        : root.children(PartsGraph(h, diagramGraph(state.diagram, o)), Disclosure(h, outlineDisclosure(o), outline))
    }
  }
}
