/** Text. iOS scales every size with the learner's text size setting. */
import type { Native } from "@effect/ui-native"
import { type HeadingLevel, headingRoles, type TextOptions, type Tone } from "../options/text.ts"
import { layout, type } from "../tokens.ts"
import { color, textStyle } from "./theme.ts"

const toneColor = {
  default: color.text,
  quiet: color.textQuiet,
  muted: color.textMuted
} satisfies Record<Tone, Native.Color>

/** The look of a role and tone, for text inside another primitive. */
export const textLook = (o: TextOptions = {}): Native.TextStyle => ({
  ...textStyle[o.role ?? "body"],
  color: toneColor[o.tone ?? "default"],
  ...(o.numeric === true ? { fontVariant: ["tabular-nums"] } : {})
})

/** A paragraph. It shrinks to fit a row, as text on the web does, unless `nowrap` keeps it whole. */
export const Text = <M>(h: Native.Tags<M>, o: TextOptions = {}) =>
  h.text
    .style({
      ...textLook(o),
      flexShrink: o.nowrap === true ? 0 : 1,
      ...(o.role === "reading" ? { maxWidth: layout.measure * type.reading[0] } : {})
    })
    .prop("numberOfLines", o.nowrap === true ? 1 : undefined)

/** Inline text inside a row or a sentence. A `Text` can hold it, and then it only changes the look. */
export const Span = Text

/** A heading. iOS has no levels, so the level only picks the default role. */
export const Heading = <M>(h: Native.Tags<M>, level: HeadingLevel, o: TextOptions = {}) =>
  Text(h, { role: headingRoles[level], ...o }).prop("role", "heading")

/** Text only VoiceOver reads. */
export const ScreenReaderOnly = <M>(h: Native.Tags<M>) =>
  h.text.style({ position: "absolute", width: 1, height: 1, overflow: "hidden" })
