/**
 * The tokens for a terminal. A primitive never asks which theme is on: it
 * names a colour by its role ("@text", "@agree.line"), and the app's host
 * turns the role into a colour when it sets it, the way iOS resolves a
 * colour pair when it draws. So the learner can change theme with the app
 * open, and a terminal with fewer colours gets the nearest ones it has.
 *
 * Hue never carries a meaning by itself (decisions 1 to 5): every signal
 * has a glyph as well, so a screen reads the same with no colour at all.
 */
import type { OpenTui } from "@effect/ui-opentui"
import { Record, Struct } from "effect"
import { type Link, type Signal, type State } from "../options/signal.ts"
import {
  dark,
  type Hue,
  inkStrength,
  type InkStrength,
  light,
  type Neutrals,
  type Signals,
  type Space,
  space,
  type Theme,
  themes
} from "../tokens.ts"

/** Names a colour. The host knows which one it is: see `paint`. */
export type ColorRole = `@${string}`

/** The neutral roles, by the names in `tokens.ts`. */
export const color: { readonly [K in keyof Neutrals]: ColorRole } = Record.map(
  light.neutral,
  (_, role) => `@${role}` as const
)

/** Ink at less than full strength, by the names in `tokens.ts`. */
export const ink: { readonly [K in InkStrength]: ColorRole } = Record.map(
  inkStrength,
  (_, strength) => `@ink.${strength}` as const
)

/** The signal hues, by the names in `tokens.ts`. */
export const hue: { readonly [K in keyof Signals]: { readonly [P in keyof Hue]: ColorRole } } = Record.map(
  light.signal,
  (parts, kind) => Record.map(parts, (_, part) => `@${kind}.${part}` as const)
)

/** What a terminal can show: 24-bit colour, the 256 indexed ones, or only its own two. */
export type ColorDepth = "truecolor" | "ansi256" | "mono"

/** A colour for the terminal: a hex value, and its place in the 256-colour table when that's all there is. */
export interface Paint {
  readonly hex: string
  readonly index?: number
}

/** Every role's colour in one theme. */
export interface Palette {
  readonly name: Theme["name"]
  readonly depth: ColorDepth
  readonly colors: Readonly<Record<string, Paint>>
}

const channels = (hex: string): readonly [number, number, number] => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16)
]

const hexOf = (rgb: ReadonlyArray<number>): string =>
  `#${rgb.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`.toUpperCase()

/** `over` at `strength` on top of `under`. A cell has one background, so nothing here stays see-through. */
export const blend = (over: string, under: string, strength: number): string => {
  const base = channels(under)
  return hexOf(channels(over).map((value, i) => (base[i] ?? 0) + (value - (base[i] ?? 0)) * strength))
}

const CUBE = [0, 95, 135, 175, 215, 255] as const

const nearest = (steps: ReadonlyArray<number>, value: number): number =>
  steps.reduce((best, step, i) => (Math.abs(step - value) < Math.abs((steps[best] ?? 0) - value) ? i : best), 0)

const GREYS = Array.from({ length: 24 }, (_, i) => 8 + i * 10)

const distance = (a: readonly [number, number, number], b: readonly [number, number, number]) =>
  (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2

/** The nearest of the 256 colours every terminal numbers the same way: the 6 by 6 by 6 cube and the greys. */
export const ansi256 = (hex: string): number => {
  const rgb = channels(hex)
  const [r, g, b] = [nearest(CUBE, rgb[0]), nearest(CUBE, rgb[1]), nearest(CUBE, rgb[2])] as const
  const grey = nearest(GREYS, (rgb[0] + rgb[1] + rgb[2]) / 3)
  const step = GREYS[grey] ?? 8
  const inCube = distance(rgb, [CUBE[r] ?? 0, CUBE[g] ?? 0, CUBE[b] ?? 0])
  return distance(rgb, [step, step, step]) < inCube ? 232 + grey : 16 + 36 * r + 6 * g + b
}

/** With no colour, a hue's edge and words are ink and its fill is the recessed grey: the glyph says the rest. */
const plainHue = (theme: Theme): Hue => ({
  fill: theme.neutral.sunken,
  line: theme.neutral.text,
  text: theme.neutral.text
})

const named = (name: string, hex: string): readonly [name: string, hex: string] => [`@${name}`, hex]

const colorsOf = (theme: Theme, depth: ColorDepth): Readonly<Record<string, string>> => {
  const { ground, scrim, text } = theme.neutral
  const neutral = Struct.keys(theme.neutral).map((role) =>
    named(role, role === "scrim" ? blend(scrim.slice(0, 7), ground, 0.5) : theme.neutral[role])
  )
  const strengths = Struct.keys(inkStrength).map((name) => named(`ink.${name}`, blend(text, ground, inkStrength[name])))
  const signals = Struct.keys(theme.signal).flatMap((kind) => {
    const drawn = depth === "mono" ? plainHue(theme) : theme.signal[kind]
    return Struct.keys(drawn).map((part) => named(`${kind}.${part}`, drawn[part]))
  })
  return Object.fromEntries([...neutral, ...strengths, ...signals])
}

/** One theme's colours, as many as the terminal can show. */
export const paletteOf = (name: Theme["name"], depth: ColorDepth = "truecolor"): Palette => ({
  name,
  depth,
  colors: Record.map(colorsOf(themes[name], depth), (hex): Paint =>
    depth === "truecolor" ? { hex } : { hex, index: ansi256(hex) }
  )
})

/** The two themes in full colour. */
export const palettes = { light: paletteOf("light"), dark: paletteOf("dark") } as const

/** The colour a role has in a palette, or `undefined` for a value that isn't a role. */
export const paint = (palette: Palette, value: unknown): Paint | undefined =>
  typeof value === "string" && value.startsWith("@") ? palette.colors[value] : undefined

/** What the terminal says about itself in its environment. `NO_COLOR` and a dumb terminal are taken at their word. */
export const colorDepth = (env: Readonly<Record<string, string | undefined>>): ColorDepth => {
  if ((env["NO_COLOR"] ?? "") !== "" || env["TERM"] === "dumb") return "mono"
  return /truecolor|24bit/i.test(env["COLORTERM"] ?? "") || /direct|kitty|ghostty/i.test(env["TERM"] ?? "")
    ? "truecolor"
    : "ansi256"
}

/** The glyph each signal is drawn with beside its hue. */
export const signalGlyph = {
  agree: "✓",
  conflict: "✕",
  attention: "◆",
  own: "◇",
  link1: "①",
  link2: "②",
  link3: "③"
} as const satisfies Record<Link | State, string>

/** Every glyph a signal needs: its state first, then which idea it is. */
export const signalMarks = (s: Signal | undefined): string =>
  [s?.state, s?.link].map((part) => (part === undefined ? "" : signalGlyph[part])).join("")

/** The looks a cell can have, as the terminal's attribute bits. Add them together. */
export const attribute = { none: 0, bold: 1, dim: 2, italic: 4, underline: 8, inverse: 32, strike: 128 } as const

/** A space token in rows: a step too small to see in a terminal takes none. */
export const rows = (step: Space | undefined): number => {
  const px = space[step ?? 0]
  return px <= 8 ? 0 : px <= 20 ? 1 : 2
}

/** A space token in columns. A cell is half as wide as it's tall, and things in a line may never touch. */
export const columns = (step: Space | undefined): number => {
  const px = space[step ?? 0]
  return px === 0 ? 0 : px <= 12 ? 1 : px <= 24 ? 2 : 4
}

/** Asks for a component's whole `h`, which a child component's type wants and only its builders are read from. */
export const helper = <M>(h: OpenTui.Tags<M>): OpenTui.H<M> => h as OpenTui.H<M>

/** The darkest and lightest grounds, for a host that clears the screen before the first view. */
export const ground = { light: light.neutral.ground, dark: dark.neutral.ground } as const
