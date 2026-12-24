/** A whole course in one line: a tile for each skill, in the order they're taught, filled by how far it has come. */
import type { SkillState } from "../skill-map/skill-map.logic.ts"

export interface StripSkill {
  readonly key: string
  readonly name: string
  readonly state: SkillState
}

export interface SkillStripOptions {
  /** What it's of, for screen readers: "Skills in Plato's Meno". */
  readonly label: string
  readonly skills: ReadonlyArray<StripSkill>
  /** Leaves the counts under it to screen readers. */
  readonly hideKey?: boolean
}

/** What a tile shows. Mastered and at target are both reached, so the strip draws them alike. */
export type StripFill = "reached" | "due" | "started" | "locked"

const fills: Record<SkillState, StripFill> = {
  mastered: "reached",
  at_target: "reached",
  due: "due",
  in_progress: "started",
  placing: "started",
  locked: "locked"
}
export const stripFill = (state: SkillState): StripFill => fills[state]

const fillWords: Record<StripFill, string> = { reached: "learned", due: "due", started: "learning", locked: "locked" }

/** The counts under the strip, in the order it fills. A state no skill is in is left out. */
export const stripKey = (
  skills: ReadonlyArray<StripSkill>
): ReadonlyArray<{ readonly fill: StripFill; readonly count: number; readonly words: string }> =>
  (["reached", "due", "started", "locked"] as const)
    .map((fill) => ({
      fill,
      count: skills.filter(({ state }) => stripFill(state) === fill).length,
      words: fillWords[fill]
    }))
    .filter(({ count }) => count > 0)

/** The strip in words: "2 learned, 1 due, 3 locked". */
export const stripWords = (skills: ReadonlyArray<StripSkill>): string =>
  stripKey(skills)
    .map(({ count, words }) => `${count} ${words}`)
    .join(", ")
