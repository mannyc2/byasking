import { DateTime, Duration, Option, Result } from "effect"
import { Level } from "../check.ts"
import type { Evidence } from "../policy.ts"

/** What lowers a level by itself. Agents may still lower one any time through `request_level_change`. */
export interface DemotionRules {
  /** Wrong unprompted checks needed since the last level change or unprompted correct answer. */
  readonly wrong: number
  /** Distinct local days those checks fall on. */
  readonly days: number
  /**
   * How far apart the first and the last of them have to be. As with a raise's later day, the gap keeps a midnight, or
   * a check dated in another time zone, from passing for a second day.
   */
  readonly minHoursApart: number
}

/** Two wrong unprompted checks on two local days, at least 12 hours apart. */
export const defaultDemotionRules: DemotionRules = { wrong: 2, days: 2, minHoursApart: 12 }

export interface Demotion {
  readonly from: Level
  readonly to: Level
  /** The local days of the wrong checks that called for it, in order. */
  readonly days: ReadonlyArray<string>
}

const HOUR_MS = 3_600_000

/**
 * Whether a skill's level should come down one, from its checks since the last level change (a `SkillState`'s
 * `evidence`, oldest first). Prompted misses don't count: the learner was being helped. An unprompted correct answer
 * starts the count again: a skill reviewed for a year misses now and then, and each time was got back. Level 0 has
 * nowhere to go. Pure: the projection asks after each check, and a replay gives the same answer.
 */
export const shouldDemote = (
  skill: { readonly level: Level },
  evidence: ReadonlyArray<Evidence>,
  rules: DemotionRules = defaultDemotionRules
): Option.Option<Demotion> => {
  if (skill.level <= 0) return Option.none()
  const unprompted = evidence.filter((e) => !e.prompted)
  const sinceCorrect = unprompted.slice(unprompted.findLastIndex((e) => e.outcome === "correct") + 1)
  const misses = sinceCorrect.filter((e) => e.outcome === "wrong")
  const days = [...new Set(misses.map((e) => e.day))].sort()
  if (misses.length < rules.wrong || days.length < rules.days) return Option.none()
  const times = misses.map((e) => DateTime.toEpochMillis(e.at))
  if (Math.max(...times) - Math.min(...times) < rules.minHoursApart * HOUR_MS) return Option.none()
  return Option.some({ from: skill.level, to: Level.make(skill.level - 1), days })
}

/** How long after a final the retention check comes: long enough that passing it shows memory, not recency. */
export const DELAYED_FINAL_DELAY = Duration.days(7)

/** When the delayed retention check is due, for a final passed at `passedAt`. */
export const delayedFinalDueAt = (passedAt: DateTime.Utc): DateTime.Utc =>
  DateTime.addDuration(passedAt, DELAYED_FINAL_DELAY)

/**
 * Whether a course can be marked mastered at `now`: its final passed, then a retention check passed at least 7 days
 * later, both by now. On success, the moment mastery was earned (the retention pass); otherwise what is missing, in
 * words, as `canRaise` gives it.
 */
export const canMarkMastered = (
  finalPassedAt: DateTime.Utc | null,
  retentionPassedAt: DateTime.Utc | null,
  now: DateTime.Utc
): Result.Result<DateTime.Utc, ReadonlyArray<string>> => {
  if (finalPassedAt === null || DateTime.isGreaterThan(finalPassedAt, now)) return Result.fail(["a passed final"])
  const due = delayedFinalDueAt(finalPassedAt)
  if (retentionPassedAt === null || DateTime.isGreaterThan(retentionPassedAt, now)) {
    return Result.fail([`a passed retention check on or after ${DateTime.formatIso(due)}`])
  }
  if (DateTime.isLessThan(retentionPassedAt, due)) {
    return Result.fail([
      `a retention check at least 7 days after the final: the one passed came before ${DateTime.formatIso(due)}`
    ])
  }
  return Result.succeed(retentionPassedAt)
}
