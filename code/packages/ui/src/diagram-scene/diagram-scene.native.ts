import type { Native } from "@effect/ui-native"
import { Announce, Disclosure, Skeleton, Stack, Text } from "@tutor/design-system/native"
import { space } from "@tutor/design-system/tokens"
import { keyed } from "../stage/keyed.native.ts"
import { PartsGraph } from "../stage/stage.native.ts"
import {
  DIAGRAM_FAILED,
  DIAGRAM_HEIGHT,
  diagramGraph,
  diagramOutline,
  type DiagramSceneOptions,
  outlineDisclosure,
  type OutlineLine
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
    case "CheckFailed":
      return root
        .props({ role: "group", accessibilityLabel: o.label })
        .children(Text(h, { tone: "quiet" }).children(DIAGRAM_FAILED), Outline(h, diagramOutline(state.diagram)))
    case "Ready":
      return root.children(
        PartsGraph(h, diagramGraph(state.diagram, o)),
        Disclosure(h, outlineDisclosure(o), Outline(h, diagramOutline(state.diagram)))
      )
  }
}
