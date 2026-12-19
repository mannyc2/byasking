import type { MeterOptions } from "@tutor/design-system/options"
import { type Level, levelMeanings } from "@tutor/domain"

/** How far the learner has got with one skill. Every surface says a level in the words the tutor grades by. */
export interface LevelMeterOptions {
  /** The skill: "Recollection". */
  readonly skill: string
  readonly level: Level
  /** The level to reach, shown as a notch. */
  readonly target?: Level
  /** `inline` ends a row with "Level 3". `full` adds what the level means. `glyph` is for a map. */
  readonly size?: "inline" | "full" | "glyph"
}

export const levelMeter = ({ level, size = "inline", skill, target }: LevelMeterOptions): MeterOptions => ({
  label: skill,
  value: level,
  max: levelMeanings.length - 1,
  steps: true,
  size,
  words: size === "full" ? `Level ${level}: ${levelMeanings[level] ?? ""}` : `Level ${level}`,
  ...(target === undefined ? {} : { target })
})

/** What the next level still asks for, as a checklist. The tutor sees the same one. */
export interface MissingEvidenceOptions {
  readonly to: Level
  readonly requirements: ReadonlyArray<{
    /** "A correct check on a different day". */
    readonly words: string
    readonly met: boolean
  }>
}

export const missingWords = ({ requirements, to }: MissingEvidenceOptions): string => {
  const missing = requirements.filter(({ met }) => !met).length
  if (missing === 0) return `Everything for level ${to} is there.`
  return `${missing === 1 ? "One thing is" : `${missing} things are`} missing for level ${to}.`
}

/** What a screen reader hears after each line. */
export const metWords = (met: boolean): string => (met ? "Done" : "Still missing")
