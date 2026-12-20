import { Option, Result, Schema, SchemaIssue } from "effect"
import { Grader, Outcome } from "../check.ts"
import { TextRejected, UnknownCheck } from "../errors.ts"
import type { TutorEvent } from "../events.ts"
import { Actor, CourseId, EventId, SkillId } from "../ids.ts"
import { PlainText } from "../text.ts"
import type { CheckHistory } from "./void.ts"

/** Why the learner corrected a grade, in their own words. Kept with the correction, never on an event. */
export const CorrectionReason = PlainText(280)

export interface CorrectGrade {
  /** The check to correct: the eventId it was recorded with. */
  readonly checkId: EventId
  /** The correction's own eventId, which the check is recorded again under. */
  readonly correctionId: EventId
  readonly newOutcome: Outcome
  /** Raw, as typed: decided as {@link CorrectionReason}. */
  readonly reason?: string | null | undefined
  /** Who corrected it: the learner, on their own site. */
  readonly actor: Actor
}

/**
 * What a correction leaves for the record, beside its events: the grade the agent gave, which stays in the log as the
 * voided check, the one the learner gave, why, and who changed it.
 */
export const GradeCorrection = Schema.Struct({
  checkId: EventId,
  correctionId: EventId,
  courseId: CourseId,
  skillId: SkillId,
  from: Outcome,
  to: Outcome,
  /** Who graded the check first. */
  grader: Grader,
  reason: Schema.NullOr(Schema.String),
  actor: Actor
})
export type GradeCorrection = typeof GradeCorrection.Type

export interface CorrectionDecision {
  readonly events: ReadonlyArray<TutorEvent>
  /** None when the check already has that outcome, and nothing changes. */
  readonly correction: Option.Option<GradeCorrection>
}

const issues = SchemaIssue.makeFormatterStandardSchemaV1()

const checkReason = (raw: string | null | undefined): Result.Result<string | null, TextRejected> => {
  if (raw === null || raw === undefined) return Result.succeed(null)
  return Result.mapError(
    Schema.decodeResult(CorrectionReason)(raw),
    ({ issue }) =>
      new TextRejected({ field: "reason", reason: issues(issue).issues[0]?.message ?? "it isn't plain text" })
  ).pipe(Result.map((text) => (text === "" ? null : text)))
}

/**
 * The learner's own correction of how a check was graded. The check is voided, never edited, so the agent's grade stays
 * in the log; the same check is recorded again under the correction's id with the learner's outcome. Replaying the log
 * then folds the corrected outcome into the skill's evidence and review schedule, as if the agent had graded it so.
 * A voided check is no longer part of the record, so it can't be corrected: its correction can.
 */
export const decideCorrectGrade = (
  state: CheckHistory,
  command: CorrectGrade
): Result.Result<CorrectionDecision, UnknownCheck | TextRejected> =>
  Result.gen(function* () {
    const { actor, checkId, correctionId, newOutcome } = command
    const reason = yield* checkReason(command.reason)
    const original = yield* Result.fromOption(state.check, () => new UnknownCheck({ checkId }))
    if (state.voided) return yield* Result.fail(new UnknownCheck({ checkId }))
    if (correctionId === checkId) {
      return yield* Result.fail(
        new TextRejected({ field: "eventId", reason: "it is the check's own id, and a correction needs a new one" })
      )
    }
    if (original.outcome === newOutcome) return { events: [], correction: Option.none() }
    const { courseId, grader, skillId } = original
    return {
      events: [
        { _tag: "CheckVoided", checkId, courseId, skillId },
        { ...original, checkId: correctionId, outcome: newOutcome }
      ],
      correction: Option.some({
        checkId,
        correctionId,
        courseId,
        skillId,
        from: original.outcome,
        to: newOutcome,
        grader,
        reason,
        actor
      })
    }
  })
