import { DateTime, Option } from "effect"
import type { CheckKind, Confidence, Level, Outcome, Rating } from "./check.ts"
import { Level as LevelSchema } from "./check.ts"

export interface Evidence {
  readonly kind: CheckKind
  readonly outcome: Outcome
  readonly prompted: boolean
  /** yyyy-mm-dd in the learner's local time zone */
  readonly day: string
}

export type Decision =
  | { readonly _tag: "Allowed"; readonly to: Level }
  | { readonly _tag: "Refused"; readonly missing: ReadonlyArray<string> }

/** Levels 0 to 5. A raise needs two correct checks, at least one unprompted; level 4 a different day; 5 an edge case and a teachback. */
export const canRaise = (from: Level, evidence: ReadonlyArray<Evidence>, today: string): Decision => {
  if (from >= 5) return { _tag: "Refused", missing: ["nothing: level 5 is the top"] }
  const to = LevelSchema.make(from + 1)
  const correct = evidence.filter((e) => e.outcome === "correct")
  const missing: Array<string> = []
  if (correct.length < 2) missing.push("two correct checks")
  if (!correct.some((e) => !e.prompted)) missing.push("one unprompted correct check")
  if (to >= 4 && !correct.some((e) => e.day !== today)) missing.push("a correct check on a different day")
  if (to === 5) {
    if (!correct.some((e) => e.kind === "edge_case")) missing.push("an edge_case check")
    if (!correct.some((e) => e.kind === "teachback")) missing.push("a teachback")
  }
  return missing.length === 0 ? { _tag: "Allowed", to } : { _tag: "Refused", missing }
}

export interface CheckData {
  readonly outcome: Outcome
  readonly prompted: boolean
  readonly confidence: Confidence | null
  readonly targetLevel: Level
}

/** wrong is again; partial or prompted is hard; high confidence at or above the current level is easy; otherwise good. */
export const rating = (c: CheckData, current: Level): Rating =>
  c.outcome === "wrong" ? "again"
  : c.outcome === "partial" || c.prompted ? "hard"
  : c.confidence === "high" && c.targetLevel >= current ? "easy"
  : "good"

/** The local calendar day of an instant, in a named IANA zone; falls back to UTC for an unknown zone. */
export const localDay = (at: DateTime.Utc, timeZone: string | null): string => {
  const zone = timeZone === null ? Option.none() : DateTime.zoneMakeNamed(timeZone)
  return Option.match(zone, {
    onNone: () => DateTime.formatIsoDateUtc(at),
    onSome: (z) => DateTime.formatIsoDate(DateTime.setZone(at, z))
  })
}
