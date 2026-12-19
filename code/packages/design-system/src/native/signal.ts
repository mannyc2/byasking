/** Signals on iOS: the same hues and forms as the web, as styles. */
import type { Native } from "@effect/ui-native"
import { type Signal, signalHue, type State } from "../options/signal.ts"
import { hue } from "./theme.ts"

const markForm = {
  agree: { textDecorationLine: "underline", textDecorationStyle: "double", textDecorationColor: hue.agree.line },
  conflict: {
    textDecorationLine: "line-through",
    textDecorationStyle: "solid",
    textDecorationColor: hue.conflict.line
  },
  attention: { backgroundColor: hue.attention.fill },
  own: { textDecorationLine: "underline", textDecorationStyle: "dashed", textDecorationColor: hue.own.line }
} satisfies Record<State, Native.TextStyle>

/** How text is drawn when a signal marks it: a link underlines, and a state adds or replaces the form. */
export const markLook = (s: Signal | undefined): Native.TextStyle => {
  const drawn = signalHue(s)
  return {
    ...(drawn === undefined || s?.link === undefined
      ? {}
      : { textDecorationLine: "underline", textDecorationStyle: "solid", textDecorationColor: hue[drawn].line }),
    ...(s?.state === undefined ? {} : markForm[s.state])
  }
}

/**
 * A marked phrase, which goes inside a `Text`. VoiceOver reads the whole
 * paragraph as one, so the paragraph says what a mark means if it matters.
 */
export const Mark = <M>(h: Native.Tags<M>, s: Signal, onPress?: M) => {
  const mark = h.text.style(markLook(s))
  return onPress === undefined ? mark : mark.prop("role", "link").on("press", onPress)
}
