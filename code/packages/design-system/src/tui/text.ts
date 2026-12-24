/** Text. A terminal has one size, so a role is a weight, a slant or a quieter ink. */
import type { OpenTui } from "@effect/ui-opentui"
import { type CommandOptions, copyLabel } from "../options/command.ts"
import { type HeadingLevel, headingRoles, type TextOptions, type Tone } from "../options/text.ts"
import { type TimeOptions, timeWords } from "../options/time.ts"
import type { TypeRole } from "../tokens.ts"
import { Pressable } from "./action.ts"
import { box, MEASURE, row } from "./layout.ts"
import { attribute, color, type ColorRole } from "./theme.ts"

export const toneColor = {
  default: color.text,
  quiet: color.textQuiet,
  muted: color.textMuted
} satisfies Record<Tone, ColorRole>

const roleAttributes = {
  reading: attribute.none,
  body: attribute.none,
  label: attribute.bold,
  small: attribute.none,
  code: attribute.none,
  display: attribute.bold,
  title: attribute.bold,
  heading: attribute.bold,
  subheading: attribute.bold
} satisfies Record<TypeRole, number>

const look = (o: TextOptions) => ({
  // A label is bold only in full ink: bold and quiet pull against each other.
  attributes: o.role === "label" && o.tone !== undefined ? attribute.none : roleAttributes[o.role ?? "body"],
  fg: toneColor[o.tone ?? "default"]
})

/** A paragraph. It wraps at words and shrinks to fit a row, unless `nowrap` keeps it whole. */
export const Text = <M>(h: OpenTui.Tags<M>, o: TextOptions = {}) =>
  h.text.style({
    ...look(o),
    wrapMode: o.nowrap === true ? "none" : "word",
    flexShrink: o.nowrap === true ? 0 : 1,
    ...(o.role === "reading" ? { maxWidth: MEASURE } : {})
  })

/** Words inside a `Text`. Left out, a tone or a role is the paragraph's own. */
export const Span = <M>(h: OpenTui.Tags<M>, o: TextOptions = {}) =>
  h.span.style({
    ...(o.tone === undefined ? {} : { fg: toneColor[o.tone] }),
    ...(o.role === undefined ? {} : { attributes: look(o).attributes })
  })

/** A heading. The level only picks the default role. */
export const Heading = <M>(h: OpenTui.Tags<M>, level: HeadingLevel, o: TextOptions = {}) =>
  Text(h, { role: headingRoles[level], ...o })

/** Dates and times in words. */
export const Time = <M>(h: OpenTui.Tags<M>, o: TimeOptions) => Text(h, o).children(timeWords(o))

/** The name of a key, set apart from the words around it. */
export const Kbd = <M>(h: OpenTui.Tags<M>, key: string) =>
  h.text
    .style({ fg: color.textQuiet, bg: color.sunken, attributes: attribute.bold, wrapMode: "none", flexShrink: 0 })
    .children(` ${key} `)

/** Words to take somewhere else, with Copy: a command, a code or a link. */
export const Command = <M>(h: OpenTui.Tags<M>, o: CommandOptions<M>) =>
  row(box(h.box, { surface: "sunken" }), { gap: 4, align: "start", justify: "between" })
    .style({ paddingX: 1 })
    .children(
      h.text
        .attr("aria-label", o.label)
        .style({ fg: color.text, attributes: attribute.bold, wrapMode: "char", flexShrink: 1 })
        .children(o.command),
      Pressable(h, { label: copyLabel(o.copied), size: "small", emphasis: "bare", onPress: o.onCopy })
    )
