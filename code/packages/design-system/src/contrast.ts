/**
 * Contrast, checked in code (decision 9). Every pair a primitive draws one
 * colour on another, in both themes, with the least ratio WCAG asks of it:
 * 4.5 for text, 3 for a control's edge, a signal's line and the focus ring
 * (WCAG 1.4.3 and 1.4.11). Words still waiting on the text clock aren't text
 * to read, so they aren't here.
 */
import { type Hue, type Neutrals, type Signals, type Theme } from "./tokens.ts"

/** Relative luminance of an `#RRGGBB` colour, as WCAG 2 defines it. */
const luminance = (hex: string): number => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** The contrast ratio of two `#RRGGBB` colours, from 1 to 21, in either order. */
export const contrastRatio = (a: string, b: string): number => {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return ((lighter ?? 0) + 0.05) / ((darker ?? 0) + 0.05)
}

export interface ContrastPair {
  /** What is drawn on what: "textMuted on sunken". */
  readonly name: string
  readonly fore: string
  readonly back: string
  readonly minimum: 3 | 4.5
}

const TEXT = 4.5
const EDGE = 3

type NeutralRole = keyof Neutrals

const on = (n: Neutrals, fore: NeutralRole, back: NeutralRole, minimum: 3 | 4.5): ContrastPair => ({
  name: `${fore} on ${back}`,
  fore: n[fore],
  back: n[back],
  minimum
})

const grounds = ["ground", "surface", "sunken"] as const satisfies ReadonlyArray<NeutralRole>

const neutralPairs = (n: Neutrals): ReadonlyArray<ContrastPair> => [
  ...grounds.flatMap((back) => [
    on(n, "text", back, TEXT),
    on(n, "textQuiet", back, TEXT),
    on(n, "textMuted", back, TEXT),
    on(n, "lineStrong", back, EDGE)
  ]),
  on(n, "focus", "surface", EDGE),
  on(n, "focus", "ground", EDGE),
  on(n, "onAction", "action", TEXT),
  on(n, "onDanger", "danger", TEXT),
  on(n, "onInverse", "inverse", TEXT),
  // A switch: its thumb on the track, on and off.
  on(n, "surface", "action", EDGE),
  on(n, "surface", "lineStrong", EDGE)
]

const huePairs = (n: Neutrals, kind: keyof Signals, hue: Hue): ReadonlyArray<ContrastPair> => [
  { name: `${kind} text on its fill`, fore: hue.text, back: hue.fill, minimum: TEXT },
  { name: `${kind} text on surface`, fore: hue.text, back: n.surface, minimum: TEXT },
  { name: `${kind} text on sunken`, fore: hue.text, back: n.sunken, minimum: TEXT },
  { name: `${kind} line on surface`, fore: hue.line, back: n.surface, minimum: EDGE },
  { name: `${kind} line on its fill`, fore: hue.line, back: hue.fill, minimum: EDGE }
]

/** Every pair the system draws in one theme. */
export const contrastPairs = (theme: Theme): ReadonlyArray<ContrastPair> => [
  ...neutralPairs(theme.neutral),
  ...(Object.keys(theme.signal) as ReadonlyArray<keyof Signals>).flatMap((kind) =>
    huePairs(theme.neutral, kind, theme.signal[kind])
  )
]

export interface ContrastResult extends ContrastPair {
  readonly ratio: number
}

/** The pairs in a theme that fall short, with the ratio each has. Empty when all pass. */
export const contrastFailures = (theme: Theme): ReadonlyArray<ContrastResult> =>
  contrastPairs(theme)
    .map((pair) => ({ ...pair, ratio: contrastRatio(pair.fore, pair.back) }))
    .filter((result) => result.ratio < result.minimum)
