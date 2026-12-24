/** A state in a word or two, set apart from the words around it. The words say it; the tone only helps the eye find it. */
import type { IconName } from "@tutor/design-system/options"

/**
 * `due` asks for a look, `done` is settled, `own` is the learner's, `action` is where they are now, and `neutral` is
 * only a fact. `danger` isn't one: vermilion is for what can't be undone (decision 16).
 */
export type BadgeTone = "neutral" | "due" | "done" | "own" | "action"

export interface BadgeOptions {
  readonly label: string
  readonly tone?: BadgeTone
  readonly icon?: IconName
}

/** The mark a tone has when its caller doesn't pick one, so no tone rests on its hue. */
const toneIcons: Partial<Record<BadgeTone, IconName>> = { due: "clock", done: "check" }

export const badgeIcon = ({ icon, tone = "neutral" }: BadgeOptions): IconName | undefined => icon ?? toneIcons[tone]
