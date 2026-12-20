/**
 * Our tokens as an effect-diagram look, so a diagram on the stage has the stage's colours, type and corners. Nothing here
 * names a host: the web draws with it, and so can a server that writes a picture.
 */
import * as Look from "@effect-diagram/scene/Look"
import type { Link, Signal, State } from "@tutor/design-system/options"
import {
  dark,
  family,
  type Hue,
  light,
  motion,
  opacity,
  radius,
  space,
  type Theme,
  type as scale
} from "@tutor/design-system/tokens"

type SignalHue = Link | State

/** In the order their rules apply: a state over the idea it's also linked to, and the learner's own over them all. */
const HUES = ["link1", "link2", "link3", "attention", "agree", "conflict", "own"] as const satisfies ReadonlyArray<
  keyof Theme["signal"]
>
const SHADES = ["fill", "line", "text"] as const satisfies ReadonlyArray<keyof Hue>

/** The steps `diverging` starts with. No drawing reads that list by itself, so our signals can follow them. */
const STEPS = 7

/**
 * A signal's colour as one of the look's own names, so it follows light and dark, and the library can check what's
 * written on it.
 */
const token = (hue: SignalHue, shade: keyof Hue): string =>
  `diverging.${STEPS + HUES.indexOf(hue) * SHADES.length + SHADES.indexOf(shade)}`

const paletteOf = ({ neutral, signal }: Theme, steps: ReadonlyArray<string>) => ({
  canvas: neutral.surface,
  surface: neutral.surface,
  subtle: neutral.ground,
  muted: neutral.sunken,
  grid: neutral.line,
  border: neutral.lineStrong,
  edge: neutral.textMuted,
  strong: neutral.text,
  text: neutral.text,
  text2: neutral.textQuiet,
  textOnAccent: neutral.onAction,
  // Hue is kept for signals (decision 1), so a chart's first series, a map's root and the board's own marks are ink.
  accent: neutral.action,
  accentTint: neutral.sunken,
  accentLine: neutral.textQuiet,
  accentText: neutral.text,
  danger: signal.conflict.line,
  dangerTint: signal.conflict.fill,
  warning: signal.link2.line,
  success: signal.agree.line,
  // What a chart tells its other series apart by, the links first.
  categorical: [
    signal.link1.line,
    signal.link2.line,
    signal.link3.line,
    signal.own.line,
    neutral.textMuted,
    signal.agree.line,
    signal.conflict.line,
    signal.attention.line
  ],
  diverging: [...steps.slice(0, STEPS), ...HUES.flatMap((hue) => SHADES.map((shade) => signal[hue][shade]))]
})

const step = ([size, line, weight]: readonly [number, number, number, string]) => ({
  size,
  line: Math.round(size * line),
  weight
})

/** The hues of a signal: the idea it's linked to, and its state. */
const huesOf = (signal: Signal | undefined): ReadonlyArray<SignalHue> =>
  HUES.filter((hue) => hue === signal?.link || hue === signal?.state)

/** The classes a part of a flowchart takes for its signal, such as `sig-link1 sig-agree`. */
export const signalClass = (signal: Signal | undefined): string | undefined =>
  huesOf(signal)
    .map((hue) => `sig-${hue}`)
    .join(" ") || undefined

/** An edge that argues against what it leads to. */
export const AGAINST_CLASS = "against"

const inFull = { color: "text", opacity: 1 } as const

/** How each signal is drawn on any type's parts. Dashed means the learner's own, and only that (decision 19). */
const FORMS: Readonly<Record<SignalHue, Look.Style>> = {
  link1: { ...inFull, fill: token("link1", "fill"), stroke: token("link1", "line"), strokeWidth: 2 },
  link2: { ...inFull, fill: token("link2", "fill"), stroke: token("link2", "line"), strokeWidth: 2 },
  link3: { ...inFull, fill: token("link3", "fill"), stroke: token("link3", "line"), strokeWidth: 2 },
  attention: { ...inFull, fill: token("attention", "fill") },
  agree: { ...inFull, stroke: token("agree", "line"), strokeWidth: 2 },
  conflict: { ...inFull, stroke: token("conflict", "line"), strokeWidth: 2 },
  own: { ...inFull, fill: "surface", stroke: token("own", "line"), strokeWidth: 2, dash: [6, 4] }
}

/** A box with its corners cut, since a shape is drawn in straight lines. It's close to the corners of the other boxes. */
const BOX =
  "M0.024 0L0.976 0L0.993 0.019L1 0.065L1 0.935L0.993 0.981L0.976 1L0.024 1L0.007 0.981L0 0.935L0 0.065L0.007 0.019Z"

/**
 * The check and the strike that a flowchart's boxes also take, which no other type can draw. The strike slants, so it
 * crosses the words on however many lines they take.
 */
const SHAPES: Readonly<Record<"agree" | "conflict", Look.ShapeDef>> = {
  agree: { path: `${BOX} M0.9 0.5L0.925 0.64L0.97 0.34` },
  conflict: { path: `${BOX} M0.04 0.8L0.96 0.2` }
}

const signalRules = (hue: SignalHue, part: Pick<Look.Rule["when"], "class" | "ids">): ReadonlyArray<Look.Rule> => [
  Look.rule(part, FORMS[hue]),
  // A line has no inside to fill.
  ...(hue === "attention" ? [Look.rule({ ...part, collection: "edges" }, { stroke: token(hue, "line") })] : []),
  ...(hue === "agree" || hue === "conflict"
    ? [Look.rule({ ...part, type: "flowchart", collection: "nodes" }, { shape: hue })]
    : [])
]

/** The look of every diagram in the app, light and dark. */
export const tutorLook: Look.Look = Look.merge(Look.standard, {
  name: "tutor",
  metrics: {
    font: { family: family.ui, size: scale.body[0], weight: scale.body[2], lineHeight: scale.body[1] },
    mono: { family: family.code, size: scale.code[0], weight: scale.code[2], lineHeight: scale.code[1] },
    type: {
      caption: step(scale.small),
      body: step(scale.body),
      label: step(scale.label),
      heading: { ...step(scale.body), weight: scale.subheading[2] },
      title: step(scale.subheading)
    },
    space: { nodePadding: [space[3], space[4]] },
    radius: { node: radius[2], group: radius[3], bar: radius[1] }
  },
  motion: { duration: motion.duration.base },
  shapes: SHAPES,
  defs: {
    effects: {
      "picked-gap": { _tag: "Sticker", width: 2, color: "canvas" },
      picked: { _tag: "Sticker", width: 2, color: "strong" }
    }
  },
  light: paletteOf(light, Look.standard.light.diverging),
  dark: paletteOf(dark, Look.standard.dark?.diverging ?? Look.standard.light.diverging),
  rules: [
    // Its periods each take a hue of their own, which would read as a signal.
    Look.rule({ type: "timeline" }, { stroke: "border" }),
    Look.rule({ class: AGAINST_CLASS }, { stroke: token("conflict", "line") }),
    ...HUES.flatMap((hue) => signalRules(hue, { class: `sig-${hue}` }))
  ]
})

/** What the stage does to a diagram besides drawing it. */
export interface Staging {
  /** Signals on parts of a model that isn't ours, by their ids. A flowchart of ours carries them as classes. */
  readonly signals: Readonly<Record<string, Signal>>
  /** The tutor points at something, so what it doesn't point at steps back. */
  readonly focused: boolean
  readonly selectedId?: string
}

/** A part by its name in a beat, where an edge is `a>b`, and by effect-diagram's own, where it's `a->b`. */
const partNames = (id: string): Array<string> => [...new Set([id, id.replace(/(?<!-)>/, "->")])]

/** The look for one diagram as the stage has it now. */
export const stagedLook = ({ focused, selectedId, signals }: Staging): Look.Look =>
  Look.merge(tutorLook, {
    rules: [
      ...(focused ? [Look.rule({}, { opacity: opacity.dimmed })] : []),
      ...Object.entries(signals).flatMap(([id, signal]) =>
        huesOf(signal).flatMap((hue) => signalRules(hue, { ids: partNames(id) }))
      ),
      // Selected is an ink ring outside the outline its signal draws (decision 18).
      ...(selectedId === undefined
        ? []
        : [Look.rule({ ids: [selectedId] }, { opacity: 1, effect: ["picked-gap", "picked"] })])
    ]
  })
