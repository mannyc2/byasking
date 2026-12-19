import { Announce, Icon, Mark, Pressable, Row, Span, Stack } from "@tutor/design-system/web"
import { Component } from "effect/ui"
import { Html, HtmlCommand } from "effect/ui/html"
import {
  guessSentence,
  isCorrected,
  readingWords,
  StatedGuessLogic,
  StatedGuessMessage as Message,
  type StatedGuessOptions
} from "./stated-guess.logic.ts"
import { asLabel } from "../words.logic.ts"

const PickedChoice = Html.ref("StatedGuess.picked", "button")
const ChangeButton = Html.ref("StatedGuess.change", "button")

const toChange = HtmlCommand.focus(ChangeButton, () => Component.noop)

export const StatedGuessComponent = Html.component(StatedGuessLogic).make({
  // What was pressed is gone afterwards, so focus goes to what took its place.
  update: {
    PressedChange: ($) => $.run(HtmlCommand.focus(PickedChoice, () => Component.noop)),
    PressedCancel: ($) => $.run(toChange),
    PickedReading: ($) => $.run(toChange),
    PressedUndo: ($) => $.run(toChange)
  },
  view: (h, model) => {
    const { error, lead, readings, value } = h.props
    const corrected = isCorrected(model, h.props)
    const words = readingWords(h.props)
    const choices = () =>
      Row(h, { gap: 2, wrap: true })
        .attrs({ role: "group", "aria-label": lead })
        .on("keydown", ({ key }) => (key === "Escape" ? Message.PressedCancel() : undefined))
        .children(
          readings.map((reading) => {
            const picked = reading.value === value
            const choice = Pressable(h, {
              label: asLabel(reading.words),
              size: "small",
              pressed: picked,
              onPress: Message.PickedReading({ value: reading.value })
            }).key(reading.value)
            return picked ? choice.ref(PickedChoice) : choice
          }),
          Pressable(h, { label: "Cancel", size: "small", emphasis: "bare", onPress: Message.PressedCancel() })
        )
    const stated = () =>
      Row(h, { gap: 3, wrap: true }).children(
        Span(h, { role: "small", tone: "quiet" }).children(
          `${lead} `,
          corrected ? Mark(h, { state: "own" }).children(words) : words,
          "."
        ),
        Row(h)
          .class("c-guess-actions")
          .children(
            Pressable(h, { label: "Change", size: "small", emphasis: "bare", onPress: Message.PressedChange() }).ref(
              ChangeButton
            ),
            corrected &&
              Pressable(h, { label: "Undo", size: "small", emphasis: "bare", onPress: Message.PressedUndo() })
          )
      )
    return Stack(h, { gap: 1 }).children(
      model.choosing ? choices() : stated(),
      error !== undefined &&
        Row(h, { gap: 2 })
          .attr("role", "alert")
          .children(Icon(h, { name: "notice", role: "small" }), Span(h, { role: "small" }).children(error)),
      Announce(h, { text: corrected ? guessSentence(h.props) : "" })
    )
  }
})

export const StatedGuess = <M>(h: Html.H<M>, { key, onChange, ...props }: StatedGuessOptions<M>) =>
  StatedGuessComponent(h, { key, props, onEmit: { Changed: ({ value }) => onChange(value) } })
