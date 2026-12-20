import { Announce, Icon, Mark, Pressable, Row, Span, Stack } from "@tutor/design-system/web"
import { Component } from "effect/ui"
import { Html, HtmlCommand } from "effect/ui/html"
import {
  focusedReading,
  guessAnnouncement,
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
    const focused = focusedReading(h.props)
    // The sentence stays while the choices are out, as on iOS, so the learner still reads what's being changed.
    const sentence = Span(h, { role: "small", tone: "quiet" }).children(
      `${lead} `,
      corrected ? Mark(h, { state: "own" }).children(words) : words,
      "."
    )
    const choices = () =>
      Row(h, { gap: 2, wrap: true })
        .attrs({ role: "group", "aria-label": lead })
        .on("keydown", ({ key }) => (key === "Escape" ? Message.PressedCancel() : undefined))
        .children(
          readings.map((reading) => {
            const choice = Pressable(h, {
              label: asLabel(reading.words),
              size: "small",
              pressed: reading.value === value,
              onPress: Message.PickedReading({ value: reading.value })
            }).key(reading.value)
            return reading.value === focused ? choice.ref(PickedChoice) : choice
          }),
          Pressable(h, { label: "Cancel", size: "small", emphasis: "bare", onPress: Message.PressedCancel() })
        )
    const stated = () =>
      Row(h, { gap: 3, wrap: true }).children(
        sentence,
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
      model.choosing ? [sentence.key("sentence"), choices().key("choices")] : stated().key("stated"),
      error !== undefined &&
        Row(h, { gap: 2 })
          .attr("role", "alert")
          .children(Icon(h, { name: "notice", role: "small" }), Span(h, { role: "small" }).children(error)),
      Announce(h, { text: guessAnnouncement(model, h.props) }).key("said")
    )
  }
})

export const StatedGuess = <M>(h: Html.H<M>, { key, onChange, ...props }: StatedGuessOptions<M>) =>
  StatedGuessComponent(h, { key, props, onEmit: { Changed: ({ value }) => onChange(value) } })
