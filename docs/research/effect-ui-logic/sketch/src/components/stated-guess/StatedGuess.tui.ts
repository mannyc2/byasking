/**
 * StatedGuess in the terminal (OpenTUI). Same logic; keys instead of
 * pointers. `c` changes, `w` asks why, `u` undoes, Escape cancels. The
 * readings open as a `select`, and Enter on a row picks it.
 */
import { OpenTui, OpenTuiSubscription } from "@effect/ui-opentui"
import { canUndo, choices, sentence, StatedGuessLogic, StatedGuessMessage as M } from "./StatedGuess.logic.ts"

// The ink and signal tokens, as terminal colours. Generated from tokens.ts
// in the app; written out here.
const ink = "#161B22"
const muted = "#5B6472"

export const StatedGuessTui = OpenTui.component(StatedGuessLogic).make({
  subscriptions: ({ model }) => [
    OpenTuiSubscription.shortcuts([
      model.mode === "stated" && { key: "c", message: M.RequestedChange() },
      model.mode === "stated" && { key: "w", message: M.RequestedWhy() },
      model.mode === "stated" && canUndo(model) && { key: "u", message: M.RequestedUndo() },
      model.mode === "choosing" && { key: "escape", message: M.CancelledChange(), whileTyping: true },
      model.mode === "why" && { key: "escape", message: M.DismissedWhy(), whileTyping: true }
    ].filter((s) => s !== false))
  ],
  view: (h, model) => {
    const props = h.props
    const options = choices(props, model)
    return h.box.style({ flexDirection: "column", paddingLeft: props.density === "block" ? 2 : 0 }).children(
      model.mode === "choosing"
        ? h.select
          .style({ height: Math.min(options.length, 6) })
          .options(options.map((c) => ({ name: c.current ? `${c.label} (now)` : c.label, description: "" })))
          .selectedIndex(Math.max(0, options.findIndex((c) => c.current)))
          .focused(true)
          .on("itemSelected", ({ index }) => M.PickedReading({ readingId: options[index]?.id ?? model.shown }))
        : h.text.style({ fg: ink }).children(sentence(props, model)),
      model.mode === "why" && h.text.style({ fg: muted }).children(props.guess.why),
      h.text.style({ fg: muted }).children(
        model.mode === "stated" ? (canUndo(model) ? "c change  w why  u undo" : "c change  w why") : "esc back"
      ),
      model.error !== null && h.text.style({ fg: "#B54708" }).children(model.error)
    )
  }
})
