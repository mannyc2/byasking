import { DateTime } from "effect"
import type { Card, LadderCard, Rating } from "@tutor/domain"

const LAST_DAYS = 60
/** Days until the next review at each ladder step. */
export const LADDER_DAYS = [1, 3, 7, 14, 30, LAST_DAYS] as const
const TOP = LADDER_DAYS.length - 1

const clamp = (n: number) => Math.max(0, Math.min(TOP, n))

/**
 * The ladder: again goes back to the first step, hard stays, good climbs one, easy climbs two.
 * A correct review never brings a due date forward, and a wrong one never lengthens the interval.
 */
export const ladderNext = (card: Card, rate: Rating, at: DateTime.Utc): LadderCard => {
  const step =
    rate === "again"
      ? 0
      : rate === "hard"
        ? clamp(card.step)
        : rate === "good"
          ? clamp(card.step + 1)
          : clamp(card.step + 2)
  return {
    _tag: "Ladder",
    step,
    due: DateTime.add(at, { days: LADDER_DAYS[step] ?? LAST_DAYS }),
    reps: card.reps + 1,
    lapses: rate === "again" && card.step >= 0 ? card.lapses + 1 : card.lapses
  }
}
