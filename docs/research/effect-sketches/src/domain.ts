// packages/domain: shared by server, MCP tools, agent and web client.
import { Schema } from "effect"
import { Model } from "effect/schema"

export const LearnerId = Schema.String.pipe(Schema.brand("LearnerId"))
export type LearnerId = typeof LearnerId.Type
export const TopicId = Schema.String.pipe(Schema.brand("TopicId"))
export type TopicId = typeof TopicId.Type
export const SkillId = Schema.String.pipe(Schema.brand("SkillId"))
export type SkillId = typeof SkillId.Type

// Level 0..5 is a branded Int: it can only be made by decoding or Level.make.
export const Level = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 5 })).pipe(Schema.brand("Level"))
export type Level = typeof Level.Type

// The design doc's 500-char cap lives in the schema, so the MCP tool JSON Schema,
// the HTTP API and the DB insert all enforce the same rule.
export const FreeText = Schema.String.check(Schema.isMaxLength(500)).annotate({
  description: "Short text, at most 500 characters"
})

export const CheckKind = Schema.Literals(["recall", "explain", "apply", "edge_case", "teachback", "diagnostic"])
export type CheckKind = typeof CheckKind.Type
export const Outcome = Schema.Literals(["correct", "partial", "incorrect"])
export type Outcome = typeof Outcome.Type

// One field list -> select/insert/update/json variants.
export class Mastery extends Model.Class<Mastery>("Mastery")({
  learnerId: LearnerId,
  skillId: SkillId,
  level: Level,
  stability: Schema.Finite,
  difficulty: Schema.Finite,
  dueAt: Schema.NullOr(Schema.DateTimeUtc),
  reps: Schema.Int,
  lapses: Schema.Int,
  updatedAt: Model.DateTimeUpdate
}) {}

export const CheckId = Schema.String.pipe(Schema.brand("CheckId"))
export class Check extends Model.Class<Check>("Check")({
  id: Model.UuidV4Insert(CheckId),
  learnerId: LearnerId,
  skillId: SkillId,
  kind: CheckKind,
  outcome: Outcome,
  prompted: Schema.Boolean,
  note: Schema.NullOr(FreeText),
  createdAt: Model.DateTimeInsert
}) {}

// Domain errors: one tagged class per case the caller can act on.
export class SkillNotFound extends Schema.TaggedError<SkillNotFound>()("SkillNotFound", { skillId: SkillId }) {}
export class LevelChangeRefused extends Schema.TaggedError<LevelChangeRefused>()("LevelChangeRefused", {
  missing: Schema.Array(Schema.String)
}) {}

// Pure level rule: returns data, not effects, so it is trivially property-testable.
export interface Evidence {
  readonly kind: CheckKind
  readonly outcome: Outcome
  readonly prompted: boolean
  readonly day: string // yyyy-mm-dd in learner tz
}
export type Decision =
  | { readonly _tag: "Allowed"; readonly to: Level }
  | { readonly _tag: "Refused"; readonly missing: ReadonlyArray<string> }

export const canRaise = (from: Level, evidence: ReadonlyArray<Evidence>, today: string): Decision => {
  const to = Level.make(Math.min(5, from + 1))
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
