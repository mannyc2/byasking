/** The stage's parts in box-drawing characters. */
import type { OpenTui } from "@effect/ui-opentui"
import type { WordState } from "../options/clock.ts"
import { type Signal, signalHue, type State } from "../options/signal.ts"
import type { NodeOptions, PointOptions, SceneOptions, TrackOptions } from "../options/stage.ts"
import { pressable } from "./action.ts"
import { attribute, color, type ColorRole, hue, signalMarks } from "./theme.ts"

/** The stage's frame. Its name sits in the line, so it takes no room. */
export const Scene = <M>(h: OpenTui.Tags<M>, o: SceneOptions) =>
  h.box
    .attr("aria-label", o.label)
    .title(` ${o.label} `)
    .style({
      flexDirection: "column",
      flexShrink: 0,
      border: true,
      borderStyle: "rounded",
      borderColor: color.line,
      titleColor: color.textMuted,
      backgroundColor: color.surface,
      paddingX: 2,
      paddingY: 1,
      rowGap: 1,
      ...(o.size === "compact" ? {} : { minHeight: 12 })
    })

/** The scene's top line: where you are, the step, controls. */
export const SceneBar = <M>(h: OpenTui.Tags<M>) =>
  h.box.style({ flexDirection: "row", alignItems: "center", columnGap: 2, flexShrink: 0 })

/** The scene's content, centred in the space left. */
export const SceneBody = <M>(h: OpenTui.Tags<M>) =>
  h.box.style({ flexDirection: "column", flexGrow: 1, justifyContent: "center", rowGap: 1 })

/** The learner's own outline is dashed, and nothing else is (decision 19). */
export const OWN_BORDER = {
  topLeft: "┌",
  topRight: "┐",
  bottomLeft: "└",
  bottomRight: "┘",
  horizontal: "┄",
  vertical: "┆",
  topT: "┬",
  bottomT: "┴",
  leftT: "├",
  rightT: "┤",
  cross: "┼"
}

interface NodeLook {
  readonly borderStyle: "rounded" | "double" | "single"
  readonly borderColor: ColorRole
  readonly backgroundColor: ColorRole
  readonly attributes: number
}

const nodeForm = {
  agree: { borderStyle: "double", borderColor: hue.agree.line },
  conflict: { attributes: attribute.strike },
  attention: { backgroundColor: hue.attention.fill },
  // Never filled, even when it's also one of the linked ideas (decision 23).
  own: { borderStyle: "single", backgroundColor: color.surface, borderColor: hue.own.line }
} as const satisfies Record<State, Partial<NodeLook>>

const nodeLook = (s: Signal | undefined): NodeLook => {
  const drawn = s?.link === undefined ? undefined : signalHue(s)
  return {
    borderStyle: "rounded",
    borderColor: drawn === undefined ? color.lineStrong : hue[drawn].line,
    backgroundColor: drawn === undefined ? color.surface : hue[drawn].fill,
    attributes: attribute.none,
    ...(s?.state === undefined ? {} : nodeForm[s.state])
  }
}

/** What's written in the outline of a thing the learner picked. */
export const PICKED = "picked"

/**
 * One thing on the stage. Its signal is an outline and a glyph before its
 * words. Picked, it says so in a heavy outline of ink; with the keyboard on
 * it, the outline takes the focus colour.
 */
export const Node = <M>(h: OpenTui.Tags<M>, o: NodeOptions<M>) => {
  const look = nodeLook(o.signal)
  const marks = signalMarks(o.signal)
  const drawn = signalHue(o.signal)
  const picked = o.selected === true
  const dimmed = o.dimmed === true
  return pressable(h, o.onPress)
    .attr("aria-label", o.label)
    .attr("aria-selected", o.selected === undefined ? undefined : String(picked))
    .title(picked ? ` ${PICKED} ` : undefined)
    .style({
      border: true,
      borderStyle: picked ? "heavy" : look.borderStyle,
      borderColor: picked ? color.text : dimmed ? color.line : look.borderColor,
      focusedBorderColor: color.focus,
      titleColor: color.text,
      backgroundColor: look.backgroundColor,
      ...(o.signal?.state === "own" && !picked ? { customBorderChars: OWN_BORDER } : {}),
      flexDirection: "row",
      columnGap: 1,
      paddingX: 1,
      flexShrink: 0
    })
    .children(
      marks !== "" &&
        drawn !== undefined &&
        h.text
          .style({ fg: hue[drawn].line, attributes: attribute.bold, flexShrink: 0, wrapMode: "none" })
          .children(marks),
      h.text
        .style({
          fg: dimmed ? color.textWaiting : color.text,
          attributes: look.attributes + (o.reading === true ? attribute.italic : attribute.none),
          flexShrink: 1
        })
        .children(o.label)
    )
}

/** A bracket joining `count` equal columns above to one thing below. */
export const Join = <M>(h: OpenTui.Tags<M>, count: number) =>
  h.box
    .attr("aria-hidden", "true")
    .style({ flexDirection: "column", alignItems: "center", flexShrink: 0 })
    .children(
      count > 1 &&
        h.box.style({
          height: 1,
          alignSelf: "stretch",
          marginX: `${Math.round(50 / count)}%`,
          border: ["left", "bottom", "right"],
          borderStyle: "rounded",
          borderColor: color.lineStrong
        }),
      h.text.style({ fg: color.lineStrong }).children("│"),
      h.text.style({ fg: color.textMuted }).children("▼")
    )

/** Ordered points on a line. Children are `Point`s. */
export const Track = <M>(h: OpenTui.Tags<M>, o: TrackOptions) =>
  h.box.attr("aria-label", o.label).style({ flexDirection: o.axis === "vertical" ? "column" : "row", flexShrink: 0 })

export interface TerminalPointOptions extends PointOptions {
  /** A heavy line on from it, for a stretch the scene talks about. */
  readonly stretch?: boolean
  /** Nothing comes after it, so the line stops there. */
  readonly last?: boolean
}

/** One point: a dot on the line, or its signal's glyph, with what's said about it beside or below. */
export const Point = <M>(h: OpenTui.Tags<M>, o: TerminalPointOptions = {}) => {
  const drawn = signalHue(o.signal)
  const marks = signalMarks(o.signal)
  const dot = h.text
    .style({
      fg: drawn === undefined ? color.lineStrong : hue[drawn].line,
      attributes: attribute.bold,
      wrapMode: "none",
      flexShrink: 0
    })
    .children(marks === "" ? "○" : marks)
  const vertical = o.axis === "vertical"
  const line = h.box.style({
    flexGrow: 1,
    borderStyle: o.stretch === true ? "heavy" : "single",
    borderColor: o.stretch === true ? hue.attention.line : color.lineStrong,
    ...(vertical ? { width: 1, border: ["left"] } : { height: 1, border: ["top"] })
  })
  const body = h.box.style({ flexDirection: "column", flexShrink: 1, flexGrow: 1, paddingBottom: vertical ? 1 : 0 })
  return body.forward((content) =>
    h.box
      .style(
        vertical
          ? { flexDirection: "row", columnGap: 2, flexShrink: 0 }
          : { flexDirection: "column", flexGrow: 1, flexShrink: 1, flexBasis: 0, paddingRight: 1 }
      )
      .children(
        h.box
          .style({ flexDirection: vertical ? "column" : "row", flexShrink: 0, ...(vertical ? { width: 2 } : {}) })
          .children(dot, o.last !== true && line),
        content
      )
  )
}

const wordLook = {
  said: {},
  current: { fg: color.text, attributes: attribute.bold },
  waiting: { fg: color.textWaiting }
} as const satisfies Record<WordState, object>

/** One word on the text clock, inside a `Text`. A word already said takes the paragraph's own ink. */
export const Word = <M>(h: OpenTui.Tags<M>, state: WordState) => h.span.style(wordLook[state])
