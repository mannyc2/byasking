import type { Native } from "@effect/ui-native"
import { Announce, ChoiceGroup, Node, Pressable, Stack, Text } from "@tutor/design-system/native"
import { keyed } from "../stage/keyed.native.ts"
import { type ChoiceAnswerOptions, choiceButton, choiceList, choiceNews, choiceNodes } from "./choice-answer.logic.ts"

const Nodes = <M>(h: Native.Tags<M>, o: ChoiceAnswerOptions<M>) =>
  Stack(h, { gap: 3 })
    .props({ role: "group", accessibilityLabel: o.label })
    .children(
      o.hideLabel !== true && Text(h, { role: "label" }).prop("accessible", false).children(o.label),
      choiceNodes(o).map(({ value, ...node }) => Node(h, node).key(value))
    )

export const ChoiceAnswer = <M>(h: Native.Tags<M>, o: ChoiceAnswerOptions<M>) => {
  const send = choiceButton(o)
  return Stack(h, { gap: 4 })
    .key(o.key)
    .children(
      o.form === "list" && o.state._tag !== "Submitted" ? ChoiceGroup(h, choiceList(o)) : Nodes(h, o),
      send !== undefined && Pressable(h, send),
      keyed(`${o.key}:news`, Announce(h, { text: choiceNews(o) }))
    )
}
