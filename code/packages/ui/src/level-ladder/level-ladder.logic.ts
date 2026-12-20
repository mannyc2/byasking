/** Every level of one skill, top first, in the words the tutor grades by. */
import type { Signal } from "@tutor/design-system/options"
import { Level, levelMeanings } from "@tutor/domain"
import type { MissingEvidenceOptions } from "../level/level.logic.ts"

export interface LevelLadderOptions {
  /** The skill: "Recollection". */
  readonly skill: string
  readonly level: Level
  readonly target?: Level
  /** `full` says what every level means. `compact` names them, and says only the current one's meaning. */
  readonly size?: "full" | "compact"
  /** What the next level still asks for. Left out at the top. */
  readonly next?: MissingEvidenceOptions["requirements"]
}

export interface Rung {
  readonly level: Level
  /** "Level 3". */
  readonly name: string
  /** "uses it unaided". */
  readonly meaning: string
  readonly current: boolean
  /** The one above the current. */
  readonly next: boolean
  readonly reached: boolean
  readonly target: boolean
}

export const ladderLabel = ({ skill }: Pick<LevelLadderOptions, "skill">): string => `The levels of ${skill}`

/** From the top down, as a ladder reads. */
export const ladderRungs = ({ level, target }: Pick<LevelLadderOptions, "level" | "target">): ReadonlyArray<Rung> =>
  levelMeanings
    .map((meaning, n): Rung => ({
      level: Level.make(n),
      name: `Level ${n}`,
      meaning,
      current: n === level,
      next: n === level + 1,
      reached: n <= level,
      target: n === target
    }))
    .reverse()

/** The highlighter marks where the learner is, and nothing else on the ladder carries a hue. */
export const rungSignal = (rung: Pick<Rung, "current">): Signal | undefined =>
  rung.current ? { state: "attention" } : undefined

/** Words beside the level's name, in their own place. */
export const rungNote = (rung: Pick<Rung, "current" | "target">): string | undefined => {
  if (rung.current && rung.target) return "You're here, at your target"
  if (rung.current) return "You're here"
  return rung.target ? "Your target" : undefined
}

/** Whether a rung says what it means: all of them in full, only the current one when compact. */
export const showsMeaning = (o: Pick<LevelLadderOptions, "size">, rung: Pick<Rung, "current">): boolean =>
  o.size !== "compact" || rung.current

/** The checklist under the next rung, in full only. */
export const ladderMissing = (o: LevelLadderOptions, rung: Rung): MissingEvidenceOptions | undefined =>
  o.size === "compact" || !rung.next || o.next === undefined ? undefined : { to: rung.level, requirements: o.next }
