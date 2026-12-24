import type { OpenTui } from "@effect/ui-opentui"
import { grow, Mark, Pressable, Row, Stack, Text, TextField } from "@tutor/design-system/tui"
import { Struct } from "effect"
import { answerBar, type AnswerBarOptions } from "./answer-bar.logic.ts"

/** What the learner picked, then the field and Send on one line. */
export const AnswerBar = <M>(h: OpenTui.Tags<M>, o: AnswerBarOptions<M>) => {
  const { clear, field, send } = answerBar(o)
  return Stack(h)
    .key(o.key)
    .style({ flexShrink: 0 })
    .children(
      o.selection !== undefined &&
        Row(h, { gap: 2, align: "start" }).children(
          Text(h).children(Mark(h, { state: "own" }).children(o.selection.text)),
          clear !== undefined && Pressable(h, clear)
        ),
      Row(h, { gap: 2, align: "center" }).children(
        grow(h.box).children(TextField(h, field)),
        Pressable(h, { ...Struct.omit(send, ["icon"]), shortcut: "Enter" }).style({
          alignSelf: "center"
        })
      )
    )
}
