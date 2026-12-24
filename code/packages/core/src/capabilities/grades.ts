import { Context, Effect, Option, Result, Schema } from "effect"
import { defineContract } from "@tutor/capability"
import {
  checkHistory,
  EventId,
  findSkill,
  Outcome,
  type TextRejected,
  type TutorEvent,
  UnknownCheck,
  type WriteRefused
} from "@tutor/domain"
import { CorrectionReason, decideCorrectGrade, type GradeCorrection } from "@tutor/domain/deciders/correctGrade"
import { Declared, writeRefusals } from "../declared.ts"
import { latest, standing } from "../learner/read.ts"
import type { LearnerSnapshot } from "../ports/LearnerStore.ts"
import { SkillStanding } from "../views.ts"

export const CorrectGrade = Schema.Struct({
  eventId: EventId,
  /** The check to correct: the eventId it was recorded with, as get_skill_history lists it. */
  checkId: EventId,
  outcome: Outcome,
  reason: Schema.optional(CorrectionReason)
})
export type CorrectGrade = typeof CorrectGrade.Type

export const GradeCorrected = Schema.Struct({
  ...SkillStanding.fields,
  /** Where the check is recorded now. A later correction names this id. */
  checkId: EventId,
  from: Outcome,
  to: Outcome
})
export type GradeCorrected = typeof GradeCorrected.Type

/** Where the learner's corrections of their grades are kept, beside their checks. */
export class GradeBook extends Context.Service<
  GradeBook,
  {
    readonly correctGrade: (
      input: CorrectGrade
    ) => Effect.Effect<GradeCorrected, UnknownCheck | TextRejected | WriteRefused>
  }
>()("@tutor/core/capabilities/grades/GradeBook") {}

/** What a correction appends, the audit record it leaves, and its answer once it's in. */
export interface CorrectionWrite {
  readonly events: ReadonlyArray<TutorEvent>
  readonly correction: Option.Option<GradeCorrection>
  readonly reply: (after: LearnerSnapshot) => GradeCorrected
}

/**
 * Decides a correction against the learner's log, for a store to run in its write transaction. The caller on the
 * snapshot is who corrected it; the correction's eventId is where the check is recorded again.
 */
export const correctionWrite = (
  input: CorrectGrade,
  before: LearnerSnapshot
): Result.Result<CorrectionWrite, UnknownCheck | TextRejected> =>
  Result.gen(function* () {
    const { checkId, eventId, outcome, reason } = input
    const history = checkHistory(before.records, checkId)
    const decided = yield* decideCorrectGrade(history, {
      checkId,
      correctionId: eventId,
      newOutcome: outcome,
      reason,
      actor: before.actor
    })
    const check = yield* Result.fromOption(history.check, () => new UnknownCheck({ checkId }))
    const skill = yield* Result.fromOption(
      findSkill(before.projection, check.courseId, check.skillId),
      () => new UnknownCheck({ checkId })
    )
    const changed = Option.isSome(decided.correction)
    return {
      ...decided,
      reply: (after) => ({
        ...standing(latest(after, skill)),
        checkId: changed ? eventId : checkId,
        from: check.outcome,
        to: outcome
      })
    }
  })

export const correctGrade = defineContract("correct_grade", {
  description:
    "Correct how one of the learner's checks was graded, when they disagree with it. The first grade stays on " +
    "record; the check counts with the new outcome from now on, and the skill's reviews follow it.",
  scope: "tutor:manage",
  input: CorrectGrade,
  output: GradeCorrected,
  errors: [Declared.UnknownCheck, Declared.TextRejected, ...writeRefusals],
  annotations: { title: "Correct a grade", readOnly: false, destructive: false, idempotent: true },
  dependencies: [GradeBook],
  // The path names the check for people reading logs; the body carries it, as every POST's input does.
  http: { method: "POST", path: "/api/checks/:checkId/correct" }
})

export const Grades = correctGrade.layer((input) =>
  GradeBook.use((book) => book.correctGrade(input)).pipe(Effect.unwrapReason("WriteRefused"))
)
