/**
 * A course's cover: one geometric figure on one flat pigment, picked by its title, so a course looks the same wherever
 * it's drawn and nobody has to choose a picture. Every shape is a box or a disc, which is all iOS can draw without SVG.
 */
import { type PigmentName, pigments } from "@tutor/design-system/tokens"

/** `small` sits beside a line of text, `regular` in a row, `large` in a header. `cover` fills its box, cropped. */
export type EmblemSize = "small" | "regular" | "large" | "cover"

export interface EmblemOptions {
  /** The course's title. The same one always has the same cover. */
  readonly title: string
  readonly size?: EmblemSize
}

export interface EmblemShape {
  readonly kind: "box" | "disc"
  /** Which of the pigment's colours: `field` hides what's behind it. */
  readonly tone: "figure" | "between" | "field"
  /** The box it fills, on a square of 100. */
  readonly at: readonly [x: number, y: number, width: number, height: number]
  /** Drawn as an outline this thick, inside its box. Filled without one. */
  readonly line?: number
  /** Degrees about its own centre. */
  readonly turn?: number
}

const box = (at: EmblemShape["at"], tone: EmblemShape["tone"], more: Partial<EmblemShape> = {}): EmblemShape => ({
  kind: "box",
  at,
  tone,
  ...more
})
const disc = (at: EmblemShape["at"], tone: EmblemShape["tone"], line?: number): EmblemShape => ({
  kind: "disc",
  at,
  tone,
  ...(line === undefined ? {} : { line })
})

/** The figures, back to front. `doubled` is the Meno's: the square on a square's diagonal has twice its area. */
export const figures = {
  doubled: [
    box([17, 17, 33, 33], "between"),
    box([26.6, 26.6, 46.8, 46.8], "figure", { turn: 45 }),
    box([15, 15, 70, 70], "figure", { line: 4 })
  ],
  eclipse: [disc([36, 20, 52, 52], "between"), disc([12, 34, 44, 44], "figure")],
  ripple: [disc([10, 10, 80, 80], "between", 5), disc([24, 24, 52, 52], "figure", 5), disc([39, 39, 22, 22], "figure")],
  steps: [
    box([15, 62, 16, 22], "between"),
    box([33, 48, 16, 36], "between"),
    box([51, 32, 16, 52], "between"),
    box([69, 16, 16, 68], "figure")
  ],
  orbit: [disc([14, 14, 72, 72], "between", 4), disc([37, 37, 26, 26], "figure"), disc([66, 14, 20, 20], "figure")],
  strata: [
    box([14, 20, 52, 13], "between"),
    box([28, 36, 58, 13], "figure"),
    box([14, 52, 44, 13], "between"),
    box([36, 68, 50, 13], "figure")
  ],
  window: [
    box([15, 15, 33, 33], "figure"),
    box([52, 15, 33, 33], "between"),
    box([15, 52, 33, 33], "between"),
    disc([52, 52, 33, 33], "figure")
  ],
  rhythm: [
    box([14, 18, 7, 64], "between"),
    box([26, 18, 14, 64], "figure"),
    box([46, 18, 7, 64], "between"),
    box([58, 18, 21, 64], "figure"),
    box([84, 18, 4, 64], "between")
  ],
  horizon: [
    disc([22, 16, 56, 56], "figure"),
    box([10, 54, 80, 30], "field"),
    box([14, 58, 72, 6], "between"),
    box([24, 71, 52, 6], "between")
  ],
  nodes: [
    box([24, 36, 50, 5], "between", { turn: 27 }),
    box([24, 59, 50, 5], "between", { turn: -27 }),
    disc([12, 14, 26, 26], "figure"),
    disc([12, 60, 26, 26], "figure"),
    disc([58, 35, 30, 30], "figure")
  ]
} as const satisfies Record<string, ReadonlyArray<EmblemShape>>
export type FigureName = keyof typeof figures

// SAFETY: `Object.keys` gives back the keys of the literal above, in order.
const figureNames = Object.keys(figures) as ReadonlyArray<FigureName>
// SAFETY: the same, for the pigments.
const pigmentNames = Object.keys(pigments) as ReadonlyArray<PigmentName>

/** Picked so that the courses in our own shop window each have a cover of their own. */
const SEED = 955634

/** FNV-1a over the title, stirred once more so that near-alike titles land far apart. */
const hashOf = (title: string): number => {
  let hash = SEED
  for (const letter of title.trim().toLowerCase()) hash = Math.imul(hash ^ (letter.codePointAt(0) ?? 0), 16777619) >>> 0
  hash = Math.imul(hash ^ (hash >>> 15), 2246822519) >>> 0
  return (hash ^ (hash >>> 13)) >>> 0
}

export interface Emblem {
  readonly pigment: PigmentName
  readonly figure: FigureName
}

export const emblemOf = (title: string): Emblem => {
  const hash = hashOf(title)
  return {
    pigment: pigmentNames[hash % pigmentNames.length] ?? "indigo",
    figure: figureNames[Math.floor(hash / pigmentNames.length) % figureNames.length] ?? "doubled"
  }
}
