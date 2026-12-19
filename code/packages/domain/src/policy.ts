import { Context, DateTime, Option, Result } from "effect"
import { type CheckKind, type Confidence, Level, type Outcome, type Rating } from "./check.ts"

/** What a raise asks for, counted over the correct checks since the last level change. */
export interface RaiseRule {
  readonly correct: number
  readonly unprompted: number
  /** At least one correct check from a day other than today. */
  readonly otherDay: boolean
  /** Kinds that must each have a correct check. */
  readonly kinds: ReadonlyArray<CheckKind>
}

export interface MasteryRules {
  /** The level at which a prerequisite is ready to build on. */
  readonly readyLevel: Level
  /** `raises[n]` is what moving from level n to n + 1 asks for. The level past the last rule is the top. */
  readonly raises: ReadonlyArray<RaiseRule>
}

const BASE: RaiseRule = { correct: 2, unprompted: 1, otherDay: false, kinds: [] }

/** Levels 0 to 5: every raise needs two correct checks, one unprompted; 4 another day; 5 an edge case and a teachback. */
export const defaultMasteryRules: MasteryRules = {
  readyLevel: Level.make(3),
  raises: [
    BASE,
    BASE,
    BASE,
    { ...BASE, otherDay: true },
    { ...BASE, otherDay: true, kinds: ["edge_case", "teachback"] }
  ]
}

/** The rules in force. A Reference, so nothing has to provide it and an experiment can swap it. */
export const MasteryPolicy = Context.Reference<MasteryRules>("tutor/domain/MasteryPolicy", {
  defaultValue: () => defaultMasteryRules
})

export interface Evidence {
  readonly kind: CheckKind
  readonly outcome: Outcome
  readonly prompted: boolean
  /** yyyy-mm-dd in the learner's local time zone */
  readonly day: string
}

const counted = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`

/** The next level when its raise is earned; otherwise what is still missing, in words. */
export const canRaise = (
  from: Level,
  evidence: ReadonlyArray<Evidence>,
  today: string,
  rules: MasteryRules = defaultMasteryRules
): Result.Result<Level, ReadonlyArray<string>> => {
  const rule = rules.raises[from]
  if (rule === undefined) return Result.fail([`nothing: level ${from} is the top`])
  const correct = evidence.filter((e) => e.outcome === "correct")
  const unprompted = correct.filter((e) => !e.prompted)
  const missing: Array<string> = []
  if (correct.length < rule.correct) missing.push(counted(rule.correct - correct.length, "more correct check"))
  if (unprompted.length < rule.unprompted) {
    missing.push(counted(rule.unprompted - unprompted.length, "more unprompted correct check"))
  }
  if (rule.otherDay && !correct.some((e) => e.day !== today)) missing.push("a correct check on a different day")
  for (const kind of rule.kinds) {
    if (!correct.some((e) => e.kind === kind)) missing.push(`a correct ${kind} check`)
  }
  return missing.length === 0 ? Result.succeed(Level.make(from + 1)) : Result.fail(missing)
}

export interface RatedCheck {
  readonly outcome: Outcome
  readonly prompted: boolean
  readonly confidence: Confidence | null
  readonly targetLevel: Level
}

/** wrong is again; partial or prompted is hard; high confidence at or above the current level is easy; otherwise good. */
export const rating = (check: RatedCheck, current: Level): Rating =>
  check.outcome === "wrong"
    ? "again"
    : check.outcome === "partial" || check.prompted
      ? "hard"
      : check.confidence === "high" && check.targetLevel >= current
        ? "easy"
        : "good"

export const isTimeZone = (zone: string): boolean => Option.isSome(DateTime.zoneMakeNamed(zone))

/** The local calendar day of an instant in a named IANA zone, or in UTC for an unknown zone. */
export const localDay = (at: DateTime.Utc, timeZone: string): string =>
  Option.match(DateTime.zoneMakeNamed(timeZone), {
    onNone: () => DateTime.formatIsoDateUtc(at),
    onSome: (zone) => DateTime.formatIsoDate(DateTime.setZone(at, zone))
  })
