import { DateTime, Effect, Layer, Schema } from "effect"
import { defineContract, modelText } from "@tutor/capability"
import {
  CheckKind,
  Confidence,
  EventId,
  HintCount,
  Level,
  MisconceptionCode,
  Outcome,
  SessionHandle,
  SkillId
} from "@tutor/domain"
import { Declared, writeRefusals } from "../declared.ts"
import { Grader } from "../ports/Grader.ts"
import { LearnerStore } from "../ports/LearnerStore.ts"
import { SkillStanding } from "../views.ts"

const Codes = Schema.Array(MisconceptionCode).check(Schema.isMaxLength(10))

export const RecordCheck = Schema.Struct({
  eventId: EventId,
  sessionId: SessionHandle,
  skillId: SkillId,
  kind: CheckKind,
  outcome: Outcome,
  prompted: Schema.Boolean,
  hintCount: HintCount,
  targetLevel: Level,
  confidence: Schema.optional(Confidence),
  timeZone: Schema.optional(Schema.String.check(Schema.isMaxLength(64))),
  misconceptions: Schema.optional(Codes),
  resolvedMisconceptions: Schema.optional(Codes)
})
export type RecordCheck = typeof RecordCheck.Type

export const CheckRecordedView = Schema.Struct({
  ...SkillStanding.fields,
  /** The level before, when this check was one unprompted miss too many. */
  loweredFrom: Schema.NullOr(Level),
  raiseEligible: Schema.Boolean,
  /** What the next level still needs, in words. */
  missing: Schema.Array(Schema.String)
})
export type CheckRecordedView = typeof CheckRecordedView.Type

/** A few short lines: the agent wrote the check, so it only needs what changed because of it. */
export const recordedText = (
  { dueAt, level, loweredFrom, misconceptions, missing, raiseEligible }: CheckRecordedView,
  opening = "Recorded."
) =>
  [
    loweredFrom === null
      ? `${opening} Level ${level}.`
      : `${opening} Level ${level}, down from ${loweredFrom} for unprompted misses on two days.`,
    raiseEligible && `Level ${level + 1} is earned: call request_level_change.`,
    missing.length > 0 && `For level ${level + 1}: ${missing.join("; ")}.`,
    // The whole instant, in UTC: a date alone would be the UTC one, a day off for a learner far from it.
    dueAt !== null && `Next review ${DateTime.formatIso(dueAt)}.`,
    misconceptions.length > 0 && `Open misconceptions: ${misconceptions.join(", ")}.`
  ]
    .filter((line) => line !== false)
    .join(" ")

export const recordCheck = defineContract("record_check", {
  description:
    "Record one graded answer, without restating it. Call once per check with a new eventId; reuse it only " +
    "when retrying. misconceptions adds short snake_case codes for wrong ideas the answer showed, such as " +
    "confuses_area_with_side; resolvedMisconceptions closes open codes the learner has now got past.",
  scope: "tutor:write",
  input: RecordCheck,
  output: CheckRecordedView,
  errors: [Declared.SessionClosed, Declared.UnknownSkill, Declared.TextRejected, ...writeRefusals],
  annotations: { title: "Record a check", readOnly: false, destructive: false, idempotent: true },
  dependencies: [LearnerStore],
  http: { method: "POST", path: "/api/checks" },
  mcp: { exposed: true, toModelOutput: (view) => modelText(recordedText(view)) }
})

export const VoidCheck = Schema.Struct({ eventId: EventId, checkId: EventId })
export type VoidCheck = typeof VoidCheck.Type

export const voidCheck = defineContract("void_check", {
  description:
    "Take a check out of the learner's progress, as if it had never been recorded. Use it for one recorded " +
    "by mistake. checkId is the eventId it was recorded with; get_skill_history lists them.",
  scope: "tutor:manage",
  input: VoidCheck,
  output: SkillStanding,
  errors: [Declared.UnknownCheck, ...writeRefusals],
  annotations: { title: "Void a check", readOnly: false, destructive: true, idempotent: true },
  dependencies: [LearnerStore],
  http: { method: "POST", path: "/api/checks/void" },
  mcp: { exposed: true }
})

export const Checks = Layer.mergeAll(
  recordCheck.layer(
    Effect.map(
      Grader,
      (grader) => (input) =>
        Effect.gen(function* () {
          const store = yield* LearnerStore
          const grade = yield* grader.grade({ ...input, confidence: input.confidence ?? null })
          return yield* store.recordCheck({ ...input, grade })
        }).pipe(Effect.unwrapReason("WriteRefused"))
    )
  ),
  voidCheck.layer((input) =>
    LearnerStore.use((store) => store.voidCheck(input)).pipe(Effect.unwrapReason("WriteRefused"))
  )
)
