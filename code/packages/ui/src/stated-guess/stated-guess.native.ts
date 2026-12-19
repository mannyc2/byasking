import * as Native from "@effect/ui-native/Native"
import { Announce, Icon, Mark, Pressable, Row, Stack, Text } from "@tutor/design-system/native"
import { kitHelper } from "@tutor/design-system/native/theme"
import { space } from "@tutor/design-system/tokens"
import {
  guessSentence,
  isCorrected,
  readingWords,
  StatedGuessLogic,
  StatedGuessMessage as Message,
  type StatedGuessOptions
} from "./stated-guess.logic.ts"
import { asLabel } from "../words.logic.ts"

export const StatedGuessComponent = Native.component(StatedGuessLogic).make({
  view: (h, model) => {
    const { error, lead, readings, value } = h.props
    const corrected = isCorrected(model, h.props)
    const words = readingWords(h.props)
    const small = (label: string, onPress: typeof Message.Type) =>
      Pressable(h, { label, size: "small", emphasis: "bare", onPress })
    return Stack(h, { gap: 2 }).children(
      Text(h, { role: "small", tone: "quiet" }).children(
        `${lead} `,
        corrected ? Mark(h, { state: "own" }).children(words) : words,
        "."
      ),
      model.choosing
        ? Row(h, { gap: 2, wrap: true }).children(
            readings.map((reading) =>
              Pressable(h, {
                label: asLabel(reading.words),
                size: "small",
                pressed: reading.value === value,
                onPress: Message.PickedReading({ value: reading.value })
              }).key(reading.value)
            ),
            small("Cancel", Message.PressedCancel())
          )
        : // The buttons have room around their words. The words line up with the sentence.
          Row(h, { gap: 2 })
            .style({ marginLeft: -space[2] })
            .children(small("Change", Message.PressedChange()), corrected && small("Undo", Message.PressedUndo())),
      error !== undefined &&
        Row(h, { gap: 2 }).children(
          Icon(h, { name: "notice", role: "small" }),
          Text(h, { role: "small" }).children(error)
        ),
      Announce(h, { text: error ?? (corrected ? guessSentence(h.props) : "") })
    )
  }
})

export const StatedGuess = <M>(h: Native.Tags<M>, { key, onChange, ...props }: StatedGuessOptions<M>) =>
  StatedGuessComponent(kitHelper(h), { key, props, onEmit: { Changed: ({ value }) => onChange(value) } })
