/** Signals on the web: two data attributes, which the stylesheet turns into a hue and a form. */
import type { Html } from "effect/ui/html"
import { describeSignal, type Signal } from "../options/signal.ts"
import { decorator } from "./layout.ts"

/** Puts a signal on any element. */
export const signal = decorator<Signal | undefined>((el, s) =>
  el.attr("data-link", s?.link).attr("data-state", s?.state)
)

/** A marked phrase inside running text. Pressable when given `onPress`, e.g. to open a citation. */
export const Mark = <M>(h: Html.H<M>, s: Signal, onPress?: M) =>
  onPress === undefined
    ? signal(h.mark.class("p-mark"), s).attr("aria-description", describeSignal(s))
    : signal(h.button.class("p-mark").attr("type", "button").on("click", onPress), s).attr(
        "aria-description",
        describeSignal(s)
      )
