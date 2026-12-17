/**
 * StatedGuess on the web: the logic plus an HTML view built from the design
 * system's primitives. The host adds only what the browser has: focus moves
 * to the first reading when the choices open, and back to Change after.
 */
import { Component } from "effect/ui"
import { Html, HtmlCommand } from "effect/ui/html"
import { Pressable } from "../../../../../design-system/src/primitives/action.ts"
import { row } from "../../../../../design-system/src/primitives/layout.ts"
import { canUndo, choices, sentence, StatedGuessLogic, StatedGuessMessage as M } from "./StatedGuess.logic.ts"

const FirstReading = Html.ref("StatedGuess.firstReading", "button")
const ChangeButton = Html.ref("StatedGuess.change", "button")

export const StatedGuess = Html.component(StatedGuessLogic).make({
  // Host handlers run after the logic's, on the Model it returned.
  update: {
    RequestedChange: ($) => $.run(HtmlCommand.focus(FirstReading, () => Component.noop)),
    PickedReading: ($) => $.run(HtmlCommand.focus(ChangeButton, () => Component.noop))
  },
  view: (h, model) => {
    const props = h.props
    return h.span
      .class("p-guess")
      .attr("data-density", props.density)
      .attr("data-saving", model.saving ? "" : undefined)
      .on("keydown", ({ key }) => key === "Escape" ? M.CancelledChange() : undefined)
      .children(
        model.mode === "choosing"
          ? row(h.span, { gap: 2, wrap: true }).attr("role", "group").attr("aria-label", props.guess.lead).children(
            choices(props, model).map((c, i) =>
              (i === 0 ? Pressable(h, { size: "small", pressed: c.current, onPress: M.PickedReading({ readingId: c.id }) }).ref(FirstReading)
                : Pressable(h, { size: "small", pressed: c.current, onPress: M.PickedReading({ readingId: c.id }) }))
                .key(c.id)
                .children(c.label)
            )
          )
          : h.span.children(sentence(props, model)),
        model.mode === "stated" &&
          Pressable(h, { size: "small", emphasis: "bare", onPress: M.RequestedChange() }).ref(ChangeButton).children("Change"),
        model.mode === "stated" && canUndo(model) &&
          Pressable(h, { size: "small", emphasis: "bare", onPress: M.RequestedUndo() }).children("Undo"),
        model.mode === "why"
          ? h.span.class("p-guess-why").children(
            props.guess.why,
            Pressable(h, { size: "small", emphasis: "bare", onPress: M.DismissedWhy() }).children("Close")
          )
          : model.mode === "stated" &&
            Pressable(h, { size: "small", emphasis: "bare", onPress: M.RequestedWhy() }).children("Why"),
        model.error !== null && h.span.attr("role", "alert").children(model.error)
      )
  }
})
