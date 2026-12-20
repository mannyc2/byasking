/** Things to read: marks, meters, facts, steps, notices, and what holds their place while they load. */
import type { OpenTui } from "@effect/ui-opentui"
import type { Fact, FactsOptions } from "../options/facts.ts"
import { type MeterOptions, meterPercent, meterSteps } from "../options/meter.ts"
import type { BandOptions, NoticeOptions } from "../options/notice.ts"
import type { AnnounceOptions, ScrollOptions } from "../options/scroll.ts"
import { type Signal, signalHue, type State } from "../options/signal.ts"
import { type SkeletonOptions, skeletonLines } from "../options/skeleton.ts"
import { type Step, type StepListOptions, stepWords } from "../options/steps.ts"
import { Pressable } from "./action.ts"
import { attribute, color, hue, ink, signalMarks } from "./theme.ts"

const markForm = {
  agree: { attributes: attribute.bold },
  conflict: { attributes: attribute.strike },
  attention: { attributes: attribute.bold, bg: hue.attention.fill },
  own: { attributes: attribute.italic }
} satisfies Record<State, { readonly attributes: number; readonly bg?: string }>

/** How words are drawn when a signal marks them: a link underlines, and a state adds or replaces the form. */
export const markLook = (s: Signal | undefined) => {
  const drawn = signalHue(s)
  if (drawn === undefined) return {}
  return { fg: hue[drawn].text, ...(s?.state === undefined ? { attributes: attribute.underline } : markForm[s.state]) }
}

/**
 * A marked phrase, inside a `Text`. Its glyph comes first, so it's told apart
 * with no colour. A phrase in a terminal can't be pressed: what it names can.
 */
export const Mark = <M>(h: OpenTui.Tags<M>, s: Signal) => {
  const glyph = signalMarks(s)
  const drawn = signalHue(s)
  return h.span.style(markLook(s)).children(
    glyph !== "" &&
      drawn !== undefined &&
      // The strike and the underline belong to the words, so the glyph goes without.
      h.span.style({ fg: hue[drawn].line, attributes: attribute.none }).children(`${glyph} `)
  )
}

const FULL = "▓"
const EMPTY = "░"
/** The step to reach: darker than one that's empty, lighter than one that's filled. */
const TARGET = "▒"

/** Cells for each size. A `full` bar is as wide as a bar can be and still sit in a narrow pane. */
const barCells = { inline: 10, full: 32, glyph: 4 } as const

/** The bar of a meter as text: "▓▓▓░░". */
export const meterBar = (o: MeterOptions): string => {
  const size = o.size ?? "inline"
  if (o.steps === true) {
    const wide = size === "full" ? 4 : 1
    return meterSteps(o)
      .map((step) => (step.filled ? FULL : step.target ? TARGET : EMPTY).repeat(wide))
      .join("")
  }
  const cells = barCells[size]
  const filled = Math.round((meterPercent(o) / 100) * cells)
  // Something done never looks like nothing done, and nearly done never looks like done.
  const shown = o.value > 0 && filled === 0 ? 1 : o.value < o.max && filled === cells ? cells - 1 : filled
  return FULL.repeat(shown) + EMPTY.repeat(cells - shown)
}

export const Meter = <M>(h: OpenTui.Tags<M>, o: MeterOptions) =>
  h.box
    .attr("aria-label", o.label)
    .style({ flexDirection: o.size === "full" ? "column" : "row", columnGap: 1, flexShrink: 1 })
    .children(
      h.text.style({ fg: color.text, wrapMode: "none", flexShrink: 0 }).children(meterBar(o)),
      o.size !== "glyph" &&
        o.hideWords !== true &&
        h.text.style({ fg: o.size === "full" ? color.text : color.textQuiet }).children(o.words)
    )

/** Labelled values. A value that's a string becomes text; anything else is drawn as it is. */
export const Facts = <M, R = never>(
  h: OpenTui.Tags<M>,
  o: FactsOptions,
  facts: ReadonlyArray<Fact<string | OpenTui.NoTextInput<M, R>>>
) => {
  const inRows = o.layout === "rows"
  // Labels share a column, as wide as the longest of them.
  const label = Math.max(0, ...facts.map((fact) => fact.label.length)) + 2
  return h.box
    .style(inRows ? { flexDirection: "column" } : { flexDirection: "row", flexWrap: "wrap", columnGap: 4 })
    .children(
      facts.map((fact, i) =>
        h.box
          .key(`${i}:${fact.label}`)
          .style(inRows ? { flexDirection: "row", flexShrink: 0 } : { flexDirection: "column", flexShrink: 1 })
          .children(
            h.text
              .style({ fg: color.textMuted, flexShrink: 0, ...(inRows ? { width: label } : {}) })
              .children(fact.label),
            typeof fact.value === "string"
              ? h.text.style({ fg: color.text, flexShrink: 1 }).children(fact.value)
              : fact.value
          )
      )
    )
}

const inInk = (step: Step<unknown>) => step.state === "current" || step.state === "failed"

const stepGlyph = (step: Step<unknown>, index: number): string =>
  step.state === "done" ? "✓" : step.state === "failed" ? "!" : String(index + 1)

/** Steps in order: a check when done, its number until then, and words for what went wrong. */
export const StepList = <M>(h: OpenTui.Tags<M>, o: StepListOptions<M>) =>
  h.box
    .attr("aria-label", o.label)
    .style({ flexDirection: "column" })
    .children(
      o.steps.map((step, i) => {
        const fg = inInk(step) ? color.text : color.textMuted
        return h.box
          .key(`${i}:${step.label}`)
          .style({ flexDirection: "row", columnGap: 2, flexShrink: 0 })
          .children(
            h.text
              .style({ fg, width: 2, flexShrink: 0, attributes: inInk(step) ? attribute.bold : attribute.none })
              .children(stepGlyph(step, i)),
            h.box.style({ flexDirection: "column", flexShrink: 1, alignItems: "flex-start" }).children(
              h.text
                .attr("aria-label", `${step.label}, ${stepWords[step.state]}`)
                .style({ fg, attributes: step.state === "current" ? attribute.bold : attribute.none })
                .children(step.label),
              step.detail !== undefined && h.text.style({ fg }).children(step.detail),
              step.state === "failed" &&
                step.onRetry !== undefined &&
                Pressable(h, { label: "Try again", onPress: step.onRetry })
            )
          )
      })
    )

/** Words set apart in a page. */
export const Notice = <M>(h: OpenTui.Tags<M>, o: NoticeOptions<M>) =>
  h.box
    .style({
      flexDirection: "row",
      columnGap: 2,
      paddingX: 1,
      border: true,
      borderStyle: "rounded",
      borderColor: ink.bar,
      flexShrink: 0
    })
    .children(
      h.text.style({ fg: color.text, attributes: attribute.bold, flexShrink: 0 }).children("!"),
      h.box
        .style({ flexDirection: "column", flexGrow: 1, flexShrink: 1 })
        .children(
          h.text.style({ fg: color.text }).children(o.text),
          o.detail !== undefined && h.text.style({ fg: color.textQuiet }).children(o.detail),
          o.action !== undefined && h.box.style({ paddingTop: 1 }).children(Pressable(h, o.action))
        )
    )

/** One line across the top of a session. */
export const Band = <M>(h: OpenTui.Tags<M>, o: BandOptions<M>) =>
  h.box
    .style({ flexDirection: "row", columnGap: 2, paddingX: 1, backgroundColor: ink.empty, flexShrink: 0 })
    .children(
      h.text.style({ fg: color.text, attributes: attribute.bold, flexGrow: 1, flexShrink: 1 }).children(o.text),
      o.action !== undefined && Pressable(h, o.action),
      o.onClose !== undefined && Pressable(h, { label: "Close", emphasis: "bare", onPress: o.onClose })
    )

/** Holds the space of something that is loading. */
export const Skeleton = <M>(h: OpenTui.Tags<M>, o: SkeletonOptions = {}) =>
  h.box
    .attr("aria-hidden", "true")
    .style({ flexDirection: "column", flexShrink: 0 })
    .children(
      o.height !== undefined
        ? h.box.style({ height: Math.max(1, Math.round(o.height / 20)), backgroundColor: ink.grid })
        : skeletonLines(o).map((line, i) =>
            h.box.key(`line-${i}`).style({ height: 1, width: line.width, backgroundColor: ink.grid })
          )
    )

/** Content that scrolls inside the screen. The keyboard can stop on it, and then the arrows scroll it. */
export const Scroll = <M>(h: OpenTui.Tags<M>, o: ScrollOptions) =>
  h.scrollbox.attr("aria-label", o.label).style({
    scrollX: o.axis === "across",
    scrollY: o.axis !== "across",
    flexGrow: 1,
    flexShrink: 1
  })

/**
 * A change nothing on the screen says. A terminal has no live region, so it
 * draws nothing: the text is there for the status line to pick up, and for tests.
 */
export const Announce = <M>(h: OpenTui.Tags<M>, o: AnnounceOptions) =>
  h.box
    .key(o.key ?? "announce")
    .attr("aria-live", o.urgent === true ? "assertive" : "polite")
    .attr("aria-label", o.text)
    .style({ position: "absolute", width: 0, height: 0 })
