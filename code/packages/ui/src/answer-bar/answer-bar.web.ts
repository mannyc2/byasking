import { grow, Mark, Pressable, Row, Stack, Text, TextField } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { answerBar, type AnswerBarOptions } from "./answer-bar.logic.ts"

export const AnswerBar = <M>(h: Html.H<M>, o: AnswerBarOptions<M>) => {
  const { field, send } = answerBar(o)
  return Stack(h, { gap: 2 })
    .class("c-answer")
    .key(o.key)
    .attrs({ role: "group", "aria-label": o.label })
    .children(
      o.selection !== undefined &&
        Row(h, { gap: 2 }).children(
          Text(h).children(Mark(h, { state: "own" }).children(o.selection.text)),
          Pressable(h, {
            label: "Leave it out",
            icon: "close",
            iconOnly: true,
            size: "small",
            emphasis: "bare",
            onPress: o.selection.onClear
          })
        ),
      Row(h, { gap: 3, align: "start" }).children(grow(h.div).children(TextField(h, field)), Pressable(h, send))
    )
}
