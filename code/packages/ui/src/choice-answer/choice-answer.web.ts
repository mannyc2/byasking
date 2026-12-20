import { Announce, ChoiceGroup, Node, Pressable, Row, Stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { type ChoiceAnswerOptions, choiceButton, choiceList, choiceNews, choiceNodes } from "./choice-answer.logic.ts"

const Nodes = <M>(h: Html.H<M>, o: ChoiceAnswerOptions<M>) =>
  Stack(h, { gap: 2 }).children(
    o.hideLabel !== true && Text(h, { role: "label" }).attr("aria-hidden", "true").children(o.label),
    h.div
      .class("c-choice-nodes")
      .attrs({ role: "group", "aria-label": o.label, "data-form": o.form })
      .children(choiceNodes(o).map(({ value, ...node }) => Node(h, node).key(value)))
  )

export const ChoiceAnswer = <M>(h: Html.H<M>, o: ChoiceAnswerOptions<M>) => {
  const send = choiceButton(o)
  return Stack(h, { gap: 4 })
    .key(o.key)
    .children(
      o.form === "list" && o.state._tag !== "Submitted" ? ChoiceGroup(h, choiceList(o)) : Nodes(h, o),
      send !== undefined && Row(h).children(Pressable(h, send)),
      Announce(h, { text: choiceNews(o) })
    )
}
