/**
 * StatedGuess on iOS (and Android) through @effect/ui-native: Fabric views,
 * no React. Same logic; taps instead of clicks, and the readings show as a
 * wrapped row of pills.
 */
import { Native } from "@effect/ui-native"
import { Pressable } from "@effect/ui-native/kit"
import { canUndo, choices, sentence, StatedGuessLogic, StatedGuessMessage as M } from "./StatedGuess.logic.ts"

const ink = "#161B22"
const line = "#C9CED6"

export const StatedGuessNative = Native.component(StatedGuessLogic).make({
  view: (h, model) => {
    const props = h.props
    const pill = (label: string, onPress: typeof M.Type, pressed = false) =>
      Pressable(h, { onPress, props: { pressedStyle: { opacity: 0.6 } } })
        .style({ borderWidth: 1, borderColor: pressed ? ink : line, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 })
        .prop("accessibilityRole", "button")
        .children(h.text.style({ color: ink }).children(label))
    return h.view.style({ flexDirection: props.density === "inline" ? "row" : "column", flexWrap: "wrap", gap: 8 }).children(
      model.mode === "choosing"
        ? choices(props, model).map((c) => pill(c.label, M.PickedReading({ readingId: c.id }), c.current).key(c.id))
        : h.text.style({ color: ink, fontSize: 17 }).children(sentence(props, model)),
      model.mode === "choosing" && pill("Cancel", M.CancelledChange()),
      model.mode === "stated" && pill("Change", M.RequestedChange()),
      model.mode === "stated" && pill("Why", M.RequestedWhy()),
      model.mode === "stated" && canUndo(model) && pill("Undo", M.RequestedUndo()),
      model.mode === "why" && h.text.children(props.guess.why),
      model.mode === "why" && pill("Close", M.DismissedWhy()),
      model.error !== null && h.text.prop("accessibilityRole", "alert").children(model.error)
    )
  }
})
