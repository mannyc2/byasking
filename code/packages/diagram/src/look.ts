/**
 * The tutor's look for every diagram: its palettes, faces and corners from the design tokens, and a form for each
 * signal. The bright hues are kept for signals, so the chrome, the selection and the first drag handles are the
 * action's cobalt ink, as every control in the app is (decision 34).
 *
 * Each signal has a form as well as a hue (decision 3), so it survives greyscale: a link outlines, agreement rings,
 * conflict strikes, attention is a highlighter's fill, and the learner's own is dashed and never filled. Dashed means
 * own and only own (decision 19). Two forms need a shape only flowcharts draw, the strike and the check beside the
 * ring; every other type shows conflict by its heavy outline.
 */
import * as Look from "@effect-diagram/scene/Look"
import { Link, type Signal, State } from "@tutor/design-system/options"
import { dark, family, light, motion, radius, type Theme } from "@tutor/design-system/tokens"

/** A signal's name: a link's hue or a state. */
export type SignalName = Link | State

/** Every signal, in the order their rules apply: a state's form over a link's, and the learner's own over them all. */
export const SIGNAL_NAMES: ReadonlyArray<SignalName> = [
  "link1",
  "link2",
  "link3",
  "attention",
  "agree",
  "conflict",
  "own"
]

/**
 * The eight colours charts, pies and timelines take in turn, each kind in its own order. These places put the links
 * and greys where every kind reaches first, so a state's hue, which means something, only colours a fifth series or
 * slice, a fourth section.
 */
const SERIES = ["link1", "lineStrong", "link2", "attention", "textMuted", "link3", "conflict", "agree"] as const

/** How many steps `sequential` ramps through before the signals' fills, which a rule can name only from a palette. */
const RAMP = 7

const line = (signal: Exclude<SignalName, "own">): string => `categorical.${SERIES.indexOf(signal)}`
const fill = (signal: SignalName): string => `sequential.${RAMP + SIGNAL_NAMES.indexOf(signal)}`

const channels = (hex: string): ReadonlyArray<number> => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))

/** `over` laid on `under` at `strength`, as `#RRGGBB`. The engine takes a flat colour, not one that lets through. */
const wash = (over: string, under: string, strength: number): string => {
  const base = channels(under)
  return `#${channels(over)
    .map((value, i) => Math.round((base[i] ?? 0) + (value - (base[i] ?? 0)) * strength))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`
}

const paletteOf = ({ neutral, signal }: Theme): Partial<Look.Palette> => ({
  canvas: neutral.ground,
  surface: neutral.surface,
  subtle: neutral.sunken,
  muted: neutral.sunken,
  grid: neutral.line,
  border: neutral.lineStrong,
  edge: neutral.textMuted,
  // A chart's second series, beside the accent's ink.
  strong: neutral.textMuted,
  text: neutral.text,
  text2: neutral.textQuiet,
  textOnAccent: neutral.onAction,
  accent: neutral.action,
  // The app's wash of the action's ink: what's current, a selected row.
  accentTint: wash(neutral.action, neutral.surface, 0.1),
  accentLine: neutral.action,
  accentText: neutral.text,
  danger: signal.conflict.text,
  dangerTint: signal.conflict.fill,
  warning: signal.attention.line,
  success: signal.agree.line,
  categorical: SERIES.map((name) =>
    name === "lineStrong" || name === "textMuted" ? neutral[name] : signal[name].line
  ),
  sequential: [
    neutral.sunken,
    neutral.line,
    neutral.textWaiting,
    neutral.lineStrong,
    neutral.textMuted,
    neutral.textQuiet,
    neutral.text,
    ...SIGNAL_NAMES.map((name) => signal[name].fill)
  ],
  diverging: [
    signal.link1.text,
    signal.link1.line,
    signal.link1.fill,
    neutral.line,
    signal.link2.fill,
    signal.link2.line,
    signal.link2.text
  ]
})

const linkStyle = (link: Link): Look.Style => ({ stroke: line(link), strokeWidth: 2, fill: fill(link) })
const ownStyle: Look.Style = { stroke: "accent", strokeWidth: 2, dash: [6, 4], fill: "surface" }

/** Each signal's form, on any type's parts. Attention leaves the outline to the link it may stand beside. */
const STYLES: Readonly<Record<SignalName, Look.Style>> = {
  link1: linkStyle("link1"),
  link2: linkStyle("link2"),
  link3: linkStyle("link3"),
  attention: { fill: fill("attention"), effect: "highlighter" },
  agree: { stroke: line("agree"), strokeWidth: 2, effect: ["ring-gap", "ring"] },
  conflict: { stroke: line("conflict"), strokeWidth: 3 },
  own: ownStyle
}

/** What a flowchart draws besides: agreement's words heavier beside a check, conflict struck through or crossed. */
const onFlowchart = (signal: SignalName, when: Omit<Look.Rule["when"], "type">): ReadonlyArray<Look.Rule> => {
  if (signal === "agree") {
    return [
      Look.rule({ type: "flowchart", collection: "nodes", ...when }, { shape: "agreed", weight: 600 }),
      Look.rule({ type: "flowchart", collection: "edges", ...when }, { weight: 600 })
    ]
  }
  if (signal === "conflict") {
    return [
      Look.rule({ type: "flowchart", collection: "nodes", ...when }, { shape: "struck", strokeWidth: 2 }),
      Look.rule({ type: "flowchart", collection: "edges", ...when }, { head: "cross" })
    ]
  }
  return []
}

const rulesOf = (signal: SignalName, when: Omit<Look.Rule["when"], "type">): ReadonlyArray<Look.Rule> => [
  Look.rule(when, STYLES[signal]),
  ...onFlowchart(signal, when)
]

/** The signals a `Signal` names, in the order their rules apply. */
const namesOf = (signal: Signal): ReadonlyArray<SignalName> =>
  SIGNAL_NAMES.filter((name) => name === signal.link || name === signal.state)

/** A signal's class names: `sig-link1 sig-agree`, or an empty string when it names none. */
export const signalClass = (signal: Signal | undefined): string =>
  signal === undefined
    ? ""
    : namesOf(signal)
        .map((name) => `sig-${name}`)
        .join(" ")

/** The signal a part's class names, if it names one: what `signalClass` wrote, read back. */
export const signalOfClass = (classes: string): Signal | undefined => {
  const names = classes.split(/\s+/)
  const link = Link.literals.find((name) => names.includes(`sig-${name}`))
  const state = State.literals.find((name) => names.includes(`sig-${name}`))
  return link === undefined && state === undefined ? undefined : { link, state }
}

/** A part's key as the engine writes it. A beat names an edge `a>b`; the engine, when it has no id, `a->b`. */
export const partKey = (id: string): string => id.replace(/(?<!-)>/, "->")

/**
 * Rules that mark parts by their keys, so they reach a part with no class of its own: a sequence's message, a chart's
 * series. They win over the class a part carries.
 */
export const signalRules = (signals: Readonly<Record<string, Signal>>): ReadonlyArray<Look.Rule> =>
  SIGNAL_NAMES.flatMap((name) => {
    const ids = Object.entries(signals).flatMap(([id, signal]) =>
      namesOf(signal).includes(name) ? [...new Set([id, partKey(id)])] : []
    )
    return ids.length === 0 ? [] : rulesOf(name, { ids })
  })

/** What the tutor changes of the standard look, for a verb that takes an override (`Agent.draw`). */
export const tutorLookOverride: Look.Override = {
  name: "tutor",
  light: paletteOf(light),
  dark: paletteOf(dark),
  metrics: {
    font: { family: family.ui, size: 14, weight: 400, lineHeight: 20 / 14 },
    mono: { family: family.code, size: 13, weight: 400, lineHeight: 20 / 13 },
    radius: { node: radius[2], group: radius[3], bar: radius[1] },
    // A premise can run to a sentence, so a label wraps wider and keeps more lines before it is cut short.
    label: { wrap: 16, maxLines: 8 }
  },
  motion: { duration: motion.duration.scene, easing: { _tag: "Bezier", points: [0.2, 0, 0, 1] } },
  shapes: {
    agreed: { path: "M0 0L1 0L1 1L0 1Z M0.86 0.5L0.895 0.64L0.96 0.34" },
    struck: { path: "M0 0L1 0L1 1L0 1Z M0.03 0.5L0.97 0.5" }
  },
  defs: {
    effects: {
      "ring-gap": { _tag: "Sticker", width: 2, color: "canvas" },
      ring: { _tag: "Sticker", width: 2, color: line("agree") },
      highlighter: { _tag: "Sticker", width: 4, color: fill("attention") }
    }
  },
  rules: [
    ...SIGNAL_NAMES.flatMap((name) => rulesOf(name, { class: `sig-${name}` })),
    // What the learner made is theirs, so it is drawn as their own whatever signal it carries.
    Look.rule({ class: "made-learner" }, ownStyle)
  ]
}

/** The tutor's look, light and dark: what every diagram the tutor draws is drawn in. */
export const tutorLook: Look.Look = Look.merge(Look.standard, tutorLookOverride)
