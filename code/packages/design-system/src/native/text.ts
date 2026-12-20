/** Text. iOS scales every size with the learner's text size setting. */
import type { Native } from "@effect/ui-native"
import { type HeadingLevel, headingRoles, type TextOptions, type Tone } from "../options/text.ts"
import { layout, type } from "../tokens.ts"
import { color, textStyle } from "./theme.ts"

export const toneColor = {
  default: color.text,
  quiet: color.textQuiet,
  muted: color.textMuted
} satisfies Record<Tone, Native.Color>

/** A paragraph. It shrinks to fit a row, as text on the web does, unless `nowrap` keeps it whole. */
export const Text = <M>(h: Native.Tags<M>, o: TextOptions = {}) =>
  h.text
    .style({
      ...textStyle[o.role ?? "body"],
      color: toneColor[o.tone ?? "default"],
      ...(o.numeric === true ? { fontVariant: ["tabular-nums"] } : {}),
      flexShrink: o.nowrap === true ? 0 : 1,
      ...(o.role === "reading" ? { maxWidth: layout.measure * type.reading[0] } : {})
    })
    .prop("numberOfLines", o.nowrap === true ? 1 : undefined)

/** Inline text inside a row or a sentence. A `Text` can hold it, and then it only changes the look. */
export const Span = Text

/** A heading. iOS has no levels, so the level only picks the default role. */
export const Heading = <M>(h: Native.Tags<M>, level: HeadingLevel, o: TextOptions = {}) =>
  Text(h, { role: headingRoles[level], ...o }).prop("role", "heading")

/** Text only VoiceOver reads. Off the screen, so not even a pixel of it shows. */
export const ScreenReaderOnly = <M>(h: Native.Tags<M>) =>
  h.text.style({ position: "absolute", left: -10000, top: 0, width: 1, height: 1, overflow: "hidden" })
