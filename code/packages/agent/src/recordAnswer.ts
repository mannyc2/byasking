import { Context, DateTime, Effect, Schema } from "effect"
import { defineContract, modelText } from "@tutor/capability"
import { type CheckRecordedView, CheckRecordedView as View, Declared, LearnerStore, writeRefusals } from "@tutor/core"
import {
  CheckKind,
  Confidence,
  type CourseId,
  EventId,
  HintCount,
  Level,
  SessionHandle,
  SkillId,
  UnknownSkill
} from "@tutor/domain"
import { BudgetExhausted, GradeUnavailable, NotEntitled } from "./errors.ts"
import { DecisionGrader, toGrade } from "./grader.ts"
import { UsageMeter } from "./usage.ts"

/** The turn being answered: the course it is about and what the learner just sent. Read for grading, never stored. */
export class CurrentExchange extends Context.Service<
  CurrentExchange,
  { readonly courseId: CourseId; readonly answer: string }
>()("@tutor/agent/recordAnswer/CurrentExchange") {}

export const RecordAnswer = Schema.Struct({
  eventId: EventId,
  sessionId: SessionHandle,
  skillId: SkillId,
  kind: CheckKind,
  prompted: Schema.Boolean,
  hintCount: HintCount,
  targetLevel: Level,
  confidence: Schema.optional(Confidence),
  timeZone: Schema.optional(Schema.String.check(Schema.isMaxLength(64))),
  question: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(2000)).annotate({
    description: "The question the learner's last message answers, as you asked it. Read for grading, never stored."
  })
})
export type RecordAnswer = typeof RecordAnswer.Type

const recorded = ({ dueAt, level, misconceptions, missing, raiseEligible }: CheckRecordedView) =>
  [
    `Graded and recorded. Level ${level}.`,
    raiseEligible && `Level ${level + 1} is earned: call request_level_change.`,
    missing.length > 0 && `For level ${level + 1}: ${missing.join("; ")}.`,
    dueAt !== null && `Next review ${DateTime.formatIso(dueAt)}.`,
    misconceptions.length > 0 && `Open misconceptions: ${misconceptions.join(", ")}.`
  ]
    .filter((line) => line !== false)
    .join(" ")

/**
 * `record_check` for the hosted agent. The agent says which skill the answer was for and how it was asked; our
 * Decision grader reads the learner's own words and decides the outcome and the misconception codes. So the hosted
 * model never grades in free text, and an answer that can't be graded records nothing.
 */
export const recordAnswer = defineContract("record_answer", {
  description:
    "Grade and record the learner's last message as their answer to your question. Call it once per answer with a " +
    "new eventId. Give the question as you asked it; our grader reads it with the learner's own words and decides " +
    "the outcome and any misconception codes. Neither text is stored. If it fails with GradeUnavailable, ask again.",
  scope: "tutor:write",
  input: RecordAnswer,
  output: View,
  errors: [
    Declared.SessionClosed,
    Declared.UnknownCourse,
    Declared.UnknownSkill,
    Declared.TextRejected,
    GradeUnavailable,
    NotEntitled,
    BudgetExhausted,
    ...writeRefusals
  ],
  annotations: { title: "Grade and record an answer", readOnly: false, destructive: false, idempotent: true },
  dependencies: [LearnerStore, CurrentExchange],
  mcp: { exposed: true, toModelOutput: (view) => modelText(recorded(view)) }
})

/**
 * Asks the budget, grades, then records: a grade that can't be paid for, or fails, stops the call before anything is
 * written.
 */
export const RecordAnswerLive = recordAnswer.layer(
  Effect.map(
    Effect.all([DecisionGrader, UsageMeter]),
    ([grader, meter]) =>
      (input: RecordAnswer) =>
        Effect.gen(function* () {
          const store = yield* LearnerStore
          const { answer, courseId } = yield* CurrentExchange
          const course = yield* store.getCourse({ courseId })
          const skill = course.skills.find((s) => s.skillId === input.skillId)
          if (skill === undefined) return yield* new UnknownSkill({ skillId: input.skillId })
          yield* meter.charge("grade")
          const decision = yield* grader.grade({
            skill: { id: skill.skillId, name: skill.name, level: skill.level },
            targetLevel: input.targetLevel,
            question: input.question,
            answer,
            hintCount: input.hintCount,
            openMisconceptions: skill.misconceptions
          })
          const { question: _question, ...check } = input
          return yield* store.recordCheck(
            {
              ...check,
              outcome: decision.outcome,
              misconceptions: decision.misconceptions,
              resolvedMisconceptions: decision.resolvedMisconceptions
            },
            toGrade(decision, grader.model)
          )
        }).pipe(Effect.unwrapReason("WriteRefused"))
  )
)
