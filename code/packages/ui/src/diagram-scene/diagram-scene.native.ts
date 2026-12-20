import type { Native } from "@effect/ui-native"
import { Announce, Disclosure, Skeleton, Stack, Text } from "@tutor/design-system/native"
import { space } from "@tutor/design-system/tokens"
import { keyed } from "../stage/keyed.native.ts"
import { PartsGraph } from "../stage/stage.native.ts"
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

const Outline = <M>(h: Native.Tags<M>, lines: ReadonlyArray<OutlineLine>): Native.NoTextInput<M, never> =>
  Stack(h, { gap: 1 })
    .prop("role", "list")
    .children(
      lines.map(({ text, under }, i) =>
        h.view
          .key(`line-${i}`)
          .style({ gap: space[1] })
          .children(
            Text(h).children(text),
            under.length > 0 && h.view.style({ marginLeft: space[5] }).children(Outline(h, under))
          )
      )
    )

export const DiagramScene = <M>(h: Native.Tags<M>, o: DiagramSceneOptions<M>) => {
  const { diagram: state } = o
  const root = Stack(h, { gap: 4 }).key(o.key)
  switch (state._tag) {
    case "Loading":
      return root.children(
        keyed(`${o.key}:loading`, Announce(h, { text: `Loading ${o.label}` })),
        Skeleton(h, { height: DIAGRAM_HEIGHT })
      )
    case "CheckFailed": {
      const problems = problemLines(state.diagram)
      return root
        .props({ role: "group", accessibilityLabel: o.label, accessibilityHint: diagramFailureSummary(state) })
        .children(
          Text(h, { tone: "quiet" }).children(DIAGRAM_FAILED),
          problems.length > 0 &&
            Stack(h, { gap: 1 }).children(
              problems.map((problem, i) =>
                Text(h, { role: "small", tone: "muted" }).key(`problem-${i}`).children(problem)
              )
            ),
          Outline(h, diagramOutline(state.diagram))
        )
    }
    case "Ready": {
      const outline = Outline(h, diagramOutline(state.diagram))
      // Only our nodes and edges have an iOS drawing. A diagram of another type is in words until it has one.
      return state.diagram.nodes.length === 0
        ? root.children(Text(h, { tone: "quiet" }).children(DIAGRAM_FAILED), outline)
        : root.children(PartsGraph(h, diagramGraph(state.diagram, o)), Disclosure(h, outlineDisclosure(o), outline))
    }
  }
}
