import { Pressable, row, Span } from "@tutor/design-system/web"
import { Layer } from "effect"
import { Component } from "effect/ui"
import { Html, HtmlCommand } from "effect/ui/html"
import {
  canUndo,
  choices,
  Guesses,
  SaveCorrection,
  sentence,
  StatedGuessLogic,
  StatedGuessMessage as M
} from "./StatedGuess.logic.ts"

const FirstReading = Html.ref("StatedGuess.firstReading", "button")
const ChangeButton = Html.ref("StatedGuess.change", "button")

export const StatedGuessWebNoDeps = Html.component(StatedGuessLogic).make({
  update: {
    RequestedChange: ($) => $.run(HtmlCommand.focus(FirstReading, () => Component.noop)),
    PickedReading: ($) => $.run(HtmlCommand.focus(ChangeButton, () => Component.noop))
  },
  view: (h, model) => {
    const props = h.props
    return h.div
      .class("p-guess")
      .attr("data-part", "root")
      .attr("data-density", props.density)
      .attr("data-saving", model.saving ? "" : undefined)
      .on("keydown", ({ key }) => (key === "Escape" ? M.CancelledChange() : undefined))
      .children(
        model.mode === "choosing"
          ? row(h.div, { gap: 2, wrap: true })
              .attr("data-part", "choices")
              .attr("role", "group")
              .attr("aria-label", props.guess.lead)
              .children(
                choices(props, model).map((c, i) =>
                  (i === 0
                    ? Pressable(h, {
                        label: c.label,
                        size: "small",
                        pressed: c.current,
                        onPress: M.PickedReading({ readingId: c.id })
                      }).ref(FirstReading)
                    : Pressable(h, {
                        label: c.label,
                        size: "small",
                        pressed: c.current,
                        onPress: M.PickedReading({ readingId: c.id })
                      })
                  ).key(c.id)
                ),
                Pressable(h, { label: "Cancel", size: "small", emphasis: "bare", onPress: M.CancelledChange() })
              )
          : Span(h, { role: "small", tone: "quiet" }).attr("data-part", "text").children(sentence(props, model)),
        model.mode === "stated" &&
          Pressable(h, { label: "Change", size: "small", emphasis: "bare", onPress: M.RequestedChange() })
            .attr("data-part", "change")
            .ref(ChangeButton),
        model.mode === "stated" &&
          canUndo(model) &&
          Pressable(h, { label: "Undo", size: "small", emphasis: "bare", onPress: M.RequestedUndo() }).attr(
            "data-part",
            "undo"
          ),
        model.mode === "why"
          ? row(h.div, { gap: 2, wrap: true })
              .attr("data-part", "why")
              .children(
                Span(h, { role: "small", tone: "quiet" }).children(props.guess.why),
                Pressable(h, { label: "Close", size: "small", emphasis: "bare", onPress: M.DismissedWhy() })
              )
          : model.mode === "stated" &&
              Pressable(h, { label: "Why", size: "small", emphasis: "bare", onPress: M.RequestedWhy() }),
        model.error !== null && Span(h, { role: "small" }).attr("role", "alert").children(model.error)
      )
  }
})

export const StatedGuessWeb = StatedGuessWebNoDeps.pipe(
  Component.provide(SaveCorrection.layer.pipe(Layer.provide(Guesses.layerInstant)))
)
