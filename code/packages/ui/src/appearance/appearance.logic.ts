/** Settings: light or dark, how fast the tutor's words come out, and whether things move. Light is the default. */
import type { ChoiceGroupOptions, SliderOptions } from "@tutor/design-system/options"
import { motion } from "@tutor/design-system/tokens"
import type { CaptionOptions } from "../caption/caption.logic.ts"
import type { StatedGuessOptions } from "../stated-guess/stated-guess.logic.ts"

export type ThemeChoice = "light" | "dark" | "system"
/** `device` follows the device's own reduced motion setting. */
export type MotionChoice = "device" | "reduce" | "full"

export interface AppearanceOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** Light when left out: positive polarity reads better, so dark is only ever picked. */
  readonly theme?: ThemeChoice
  /** Words a minute on the text clock. */
  readonly wpm: number
  readonly motion: MotionChoice
  /** How many of the preview's words the clock has let out. The page runs it at `wpm`; left out, all of them. */
  readonly revealed?: number
  readonly onTheme: (theme: ThemeChoice) => M
  readonly onPace: (wpm: number) => M
  readonly onMotion: (motion: MotionChoice) => M
}

export const DEFAULT_THEME: ThemeChoice = "light"

export const PACE = { min: 150, max: 400, step: 25 } as const

/** Into the range, on a step. */
export const clampPace = (wpm: number): number => {
  const stepped = PACE.min + Math.round((wpm - PACE.min) / PACE.step) * PACE.step
  return Math.min(PACE.max, Math.max(PACE.min, stepped))
}

export const paceWords = (wpm: number): string => `${clampPace(wpm)} words a minute`

/** How long each word waits for the next, at this pace. */
export const wordDelayMs = (wpm: number): number => 60_000 / clampPace(wpm)

export const themeGroup = <M>(o: AppearanceOptions<M>): ChoiceGroupOptions<M, ThemeChoice> => ({
  key: `${o.key}:theme`,
  label: "Theme",
  layout: "segmented",
  value: o.theme ?? DEFAULT_THEME,
  choices: [
    { value: "light", label: "Light" },
    { value: "dark", label: "Dark" },
    { value: "system", label: "Like the device" }
  ],
  onPick: o.onTheme
})

export const paceSlider = <M>(o: AppearanceOptions<M>): SliderOptions<M> => ({
  key: `${o.key}:pace`,
  label: "Reading pace",
  ...PACE,
  value: clampPace(o.wpm),
  words: paceWords(o.wpm),
  marks: [
    { at: PACE.min, label: "Slower" },
    { at: motion.readingWpm, label: "Usual" },
    { at: PACE.max, label: "Faster" }
  ],
  onMove: (wpm) => o.onPace(clampPace(wpm))
})

/** A few set paces, where there's no slider. The usual pace is the text clock's own. */
export const pacePresets = [
  { wpm: 200, label: "Slower" },
  { wpm: motion.readingWpm, label: "Usual" },
  { wpm: 300, label: "Faster" },
  { wpm: PACE.max, label: "Fastest" }
] as const

/** The set pace closest to `wpm`, the slower one when it's halfway. */
export const nearestPreset = (wpm: number): number =>
  pacePresets.reduce<number>(
    (best, { wpm: preset }) => (Math.abs(preset - wpm) < Math.abs(best - wpm) ? preset : best),
    pacePresets[0].wpm
  )

export const paceChoices = <M>(o: AppearanceOptions<M>): ChoiceGroupOptions<M, string> => ({
  key: `${o.key}:pace`,
  label: "Reading pace",
  hint: paceWords(nearestPreset(o.wpm)),
  layout: "segmented",
  value: String(nearestPreset(o.wpm)),
  choices: pacePresets.map(({ label, wpm }) => ({ value: String(wpm), label })),
  onPick: (value) => o.onPace(Number(value))
})

export const previewCaption = (o: Pick<AppearanceOptions<unknown>, "revealed">): CaptionOptions => ({
  says: ["You either know what you seek, or you don't, and then you can't look for it."],
  voice: "said",
  ...(o.revealed === undefined ? {} : { revealed: o.revealed })
})

export const motionGuess = <M>(o: AppearanceOptions<M>): StatedGuessOptions<M> => ({
  key: `${o.key}:motion`,
  lead: "Reduced motion",
  value: o.motion,
  readings: [
    { value: "device", words: "follows your device" },
    { value: "reduce", words: "is always on" },
    { value: "full", words: "is always off" }
  ],
  onChange: (value) => o.onMotion(value === "reduce" || value === "full" ? value : "device")
})
