import { DateTime, Effect, Layer, Schema } from "effect"
import { defineContract, modelText } from "@tutor/capability"
import { Agent, CourseId, EventId, MisconceptionCode, SessionHandle, ShortPlan, SkillId } from "@tutor/domain"
import { Declared, writeRefusals } from "../declared.ts"
import { LearnerStore } from "../ports/LearnerStore.ts"
import { DATA_NOTE, DueReview, Instant, NextSkill } from "../views.ts"

export const StartSession = Schema.Struct({ eventId: EventId, courseId: CourseId })
export type StartSession = typeof StartSession.Type

export const SessionStartedView = Schema.Struct({
  sessionId: SessionHandle,
  dueReviews: Schema.Array(DueReview),
  /** The skill the last session left as the focus, or else the next one to teach. */
  focus: Schema.NullOr(NextSkill),
  /** What the last session left to open with. Read back as stored, so text kept under older rules still shows. */
  nextStep: Schema.NullOr(Schema.String),
  openMisconceptions: Schema.Array(Schema.Struct({ skillId: SkillId, code: MisconceptionCode })),
  /** Another agent that was tutoring this course a moment ago. */
  otherAgent: Schema.NullOr(Agent)
})
export type SessionStartedView = typeof SessionStartedView.Type

export const startSession = defineContract("start_session", {
  description:
    "Start tutoring a course. Returns the sessionId the write tools take, the reviews due, the skill to " +
    "focus on, the step the last session left, and open misconceptions. otherAgent names another agent still " +
    `tutoring the course; you may go on anyway. ${DATA_NOTE}`,
  scope: "tutor:write",
  input: StartSession,
  output: SessionStartedView,
  errors: [Declared.UnknownCourse, ...writeRefusals],
  annotations: { title: "Start a session", readOnly: false, destructive: false, idempotent: true },
  dependencies: [LearnerStore],
  http: { method: "POST", path: "/api/sessions/start" },
  mcp: { exposed: true }
})

export const EndSession = Schema.Struct({
  eventId: EventId,
  sessionId: SessionHandle,
  focusNext: Schema.optional(SkillId),
  nextStep: Schema.optional(ShortPlan)
})
export type EndSession = typeof EndSession.Type

export const SessionEndedView = Schema.Struct({ dueReviews: Schema.Int, nextDueAt: Schema.NullOr(Instant) })
export type SessionEndedView = typeof SessionEndedView.Type

export const endSession = defineContract("end_session", {
  description:
    "End a session. Its checks are already recorded, so there is nothing to sum up. If the next session " +
    "should open a certain way, give focusNext (a skill id) or nextStep (a few words, at most 120 characters).",
  scope: "tutor:write",
  input: EndSession,
  output: SessionEndedView,
  errors: [Declared.SessionClosed, Declared.UnknownSkill, ...writeRefusals],
  annotations: { title: "End a session", readOnly: false, destructive: false, idempotent: true },
  dependencies: [LearnerStore],
  http: { method: "POST", path: "/api/sessions/end" },
  mcp: {
    exposed: true,
    toModelOutput: ({ dueReviews, nextDueAt }) =>
      modelText(
        dueReviews > 0
          ? `Session ended. Reviews due now: ${dueReviews}.`
          : nextDueAt === null
            ? "Session ended. No reviews are planned yet."
            : `Session ended. Next review: ${DateTime.formatIso(nextDueAt)}.`
      )
  }
})

export const Sessions = Layer.mergeAll(
  startSession.layer((input) =>
    LearnerStore.use((store) => store.startSession(input)).pipe(Effect.unwrapReason("WriteRefused"))
  ),
  endSession.layer((input) =>
    LearnerStore.use((store) => store.endSession(input)).pipe(Effect.unwrapReason("WriteRefused"))
  )
)
