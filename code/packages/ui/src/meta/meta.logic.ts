/** A few small facts on one line, each with its icon: who made it, how many skills, who can see it. */
import type { IconName } from "@tutor/design-system/options"

export interface MetaItem {
  /** What it's about, for screen readers, where the words alone don't say: "Made by". */
  readonly label?: string
  readonly words: string
  readonly icon?: IconName
}
