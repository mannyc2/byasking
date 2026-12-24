import { Mark, Pressable, Row, Stack, Text, TextField } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { answerBar, type AnswerBarOptions } from "./answer-bar.logic.ts"

/** One box: what was picked on the stage, the words, and the button that sends both. */
export const AnswerBar = <M>(h: Html.H<M>, o: AnswerBarOptions<M>) => {
  const { clear, field, send } = answerBar(o)
  return Stack(h, { gap: 2 })
    .class("c-answer")
    .key(o.key)
    .attrs({ role: "group", "aria-label": o.label })
    .children(
      o.selection !== undefined &&
        Row(h, { gap: 1 })
          .class("c-answer-picked")
          .children(
            Text(h, { role: "small" }).children(Mark(h, { state: "own" }).children(o.selection.text)),
            clear !== undefined && Pressable(h, clear)
          ),
      h.div.class("c-answer-box").children(TextField(h, field), Pressable(h, { ...send, iconOnly: true }))
    )
}
