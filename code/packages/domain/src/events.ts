import { Schema } from "effect"
import { CheckKind, Confidence, Grader, HintCount, Level, Outcome } from "./check.ts"
import { Actor, CourseId, CourseVersion, DiagramId, EventId, SessionHandle, SkillId } from "./ids.ts"
import { MisconceptionCode } from "./text.ts"

export const SkillSeed = Schema.Struct({
  id: SkillId,
  name: Schema.String,
  prerequisites: Schema.Array(SkillId)
})
export type SkillSeed = typeof SkillSeed.Type

export const LevelChangeReason = Schema.Literals(["placement", "requested", "learner"])
export type LevelChangeReason = typeof LevelChangeReason.Type

/** Counts a diagram's revisions: 1 when it is first shown, then one more per patch. */
export const DiagramRevision = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))

/** Everything that can happen to a learner. Plain tagged structs, so events fold, cross the wire and replay as data. */
export const TutorEvent = Schema.TaggedUnion({
  Enrolled: { courseId: CourseId, title: Schema.String, version: CourseVersion, skills: Schema.Array(SkillSeed) },
  SessionStarted: { session: SessionHandle, courseId: CourseId },
  SessionEnded: {
    session: SessionHandle,
    courseId: CourseId,
    focusNext: Schema.NullOr(SkillId),
    // Plain String, not ShortPlan: what was stored once must replay even if the rules for new text grow stricter.
    // end_session decodes its input as ShortPlan before any event is made.
    nextStep: Schema.NullOr(Schema.String)
  },
  CheckRecorded: {
    checkId: EventId,
    session: SessionHandle,
    courseId: CourseId,
    skillId: SkillId,
    kind: CheckKind,
    outcome: Outcome,
    prompted: Schema.Boolean,
    hintCount: HintCount,
    confidence: Schema.NullOr(Confidence),
    targetLevel: Level,
    timeZone: Schema.NullOr(Schema.String),
    misconceptions: Schema.Array(MisconceptionCode),
    resolvedMisconceptions: Schema.Array(MisconceptionCode),
    /** The board action that carried the learner's answer, when there was one. */
    answerRef: Schema.NullOr(EventId),
    grader: Grader
  },
  CheckVoided: { checkId: EventId, courseId: CourseId, skillId: SkillId },
  LevelChanged: { courseId: CourseId, skillId: SkillId, from: Level, to: Level, reason: LevelChangeReason },
  DiagramShown: {
    diagramId: DiagramId,
    revision: DiagramRevision,
    session: SessionHandle,
    courseId: CourseId,
    skillId: SkillId
  },
  DiagramPatched: { diagramId: DiagramId, revision: DiagramRevision, session: SessionHandle, courseId: CourseId },
  BoardActionRecorded: {
    diagramId: DiagramId,
    revision: DiagramRevision,
    session: SessionHandle,
    courseId: CourseId,
    skillId: SkillId,
    picked: Schema.Array(Schema.String)
  }
})
export type TutorEvent = typeof TutorEvent.Type
export type Enrolled = Extract<TutorEvent, { readonly _tag: "Enrolled" }>
export type CheckRecorded = Extract<TutorEvent, { readonly _tag: "CheckRecorded" }>

export const EVENT_SCHEMA_VERSION = 1

/** One row of the events table, as the fold sees it. */
export const EventRecord = Schema.Struct({
  seq: Schema.Int,
  eventId: EventId,
  schemaVersion: Schema.Int,
  occurredAt: Schema.DateTimeUtcFromMillis,
  recordedAt: Schema.DateTimeUtcFromMillis,
  actor: Actor,
  event: TutorEvent
})
export type EventRecord = typeof EventRecord.Type
