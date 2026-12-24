/** Settings: light or dark, and whether things move. Light is the default. */
import type { ChoiceGroupOptions } from "@tutor/design-system/options"

export type ThemeChoice = "light" | "dark" | "system"
/** `device` follows the device's own reduced motion setting. */
export type MotionChoice = "device" | "reduce" | "full"

export interface AppearanceOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** Light when left out: positive polarity reads better, so dark is only ever picked. */
  readonly theme?: ThemeChoice
  readonly motion: MotionChoice
  readonly onTheme: (theme: ThemeChoice) => M
  readonly onMotion: (motion: MotionChoice) => M
}

export const DEFAULT_THEME: ThemeChoice = "light"

export const themeGroup = <M>(o: AppearanceOptions<M>): ChoiceGroupOptions<M, ThemeChoice> => ({
  key: `${o.key}:theme`,
  label: "Theme",
  layout: "segmented",
  value: o.theme ?? DEFAULT_THEME,
  choices: [
    { value: "light", icon: "today", label: "Light" },
    { value: "dark", icon: "moon", label: "Dark" },
    { value: "system", icon: "device", label: "Auto" }
  ],
  onPick: o.onTheme
})

export const motionGroup = <M>(o: AppearanceOptions<M>): ChoiceGroupOptions<M, MotionChoice> => ({
  key: `${o.key}:motion`,
  label: "Motion",
  layout: "segmented",
  value: o.motion,
  choices: [
    { value: "full", icon: "play", label: "Full" },
    { value: "reduce", icon: "pause", label: "Reduced" },
    { value: "device", icon: "device", label: "Auto" }
  ],
  onPick: o.onMotion
})
