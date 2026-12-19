import type { Native } from "@effect/ui-native"
import { grow, Mark, Pressable, Row, Stack, Text, TextField } from "@tutor/design-system/native"
import { answerBar, type AnswerBarOptions } from "./answer-bar.logic.ts"

export const AnswerBar = <M>(h: Native.Tags<M>, o: AnswerBarOptions<M>) => {
  const { field, send } = answerBar(o)
  return Stack(h, { gap: 2 })
    .key(o.key)
    .children(
      o.selection !== undefined &&
        Row(h, { gap: 2 }).children(
          Text(h)
            .style({ flexShrink: 1 })
            .children(Mark(h, { state: "own" }).children(o.selection.text)),
          Pressable(h, {
            label: "Leave it out",
            icon: "close",
            iconOnly: true,
            size: "small",
            emphasis: "bare",
            onPress: o.selection.onClear
          })
        ),
      Row(h, { gap: 3, align: "start" }).children(grow(h.view).children(TextField(h, field)), Pressable(h, send))
    )
}
