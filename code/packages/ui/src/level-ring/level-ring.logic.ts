/** A level as a medallion: its number inside a ring of five parts, filled as far as the learner has come. */
import { type Level, levelMeanings } from "@tutor/domain"

export interface LevelRingOptions {
  /** The skill: "Recollection". Screen readers hear it with the level. */
  readonly skill: string
  readonly level: Level
  /** The level to reach, marked on the ring. */
  readonly target?: Level | undefined
  readonly size?: "small" | "regular" | "large"
  /** Shows a lock in place of the number: what it needs isn't learned yet. */
  readonly locked?: boolean
}

const STEPS = levelMeanings.length - 1

/** How much of each fifth is left open, so the parts read as parts. */
const GAP = 0.16

export interface RingPart {
  readonly key: string
  readonly filled: boolean
  readonly target: boolean
  /** Where it starts and ends, in turns from the top. */
  readonly from: number
  readonly to: number
}

export const ringParts = ({ level, target }: Pick<LevelRingOptions, "level" | "target">): ReadonlyArray<RingPart> =>
  Array.from({ length: STEPS }, (_, i) => ({
    key: `part-${i}`,
    filled: i < level,
    target: i + 1 === target,
    from: (i + GAP / 2) / STEPS,
    to: (i + 1 - GAP / 2) / STEPS
  }))

/** A place on a circle, `turns` clockwise from its top. */
export const onCircle = (centre: number, radius: number, turns: number): readonly [x: number, y: number] => {
  const angle = (turns - 0.25) * 2 * Math.PI
  return [centre + radius * Math.cos(angle), centre + radius * Math.sin(angle)]
}

/** "Recollection, level 2 of 5: ...", or that it's locked. */
export const ringWords = ({ level, locked = false, skill }: LevelRingOptions): string =>
  locked
    ? `${skill}, locked until what it needs is learned`
    : `${skill}, level ${level} of ${STEPS}: ${levelMeanings[level] ?? ""}`
