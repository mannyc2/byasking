import { Schema } from "effect"
import { CheckKind, Confidence, HintCount, Level, Outcome } from "./check.ts"
import { Actor, CourseId, CourseVersion, EventId, SessionHandle, SkillId } from "./ids.ts"
import { MisconceptionCode } from "./text.ts"
import { BeatId } from "./beat.ts"

/** A reference into the forgettable payloads table. */
export const PayloadRef = Schema.Int.pipe(Schema.brand("PayloadRef"))
export type PayloadRef = typeof PayloadRef.Type

export const SkillSeed = Schema.Struct({
  id: SkillId,
  name: Schema.String,
  prerequisites: Schema.Array(SkillId)
})
export type SkillSeed = typeof SkillSeed.Type

/**
 * Every domain event is a TaggedStruct case of one TaggedUnion (settled 2026-12-16): no classes,
 * so events fold inside transactionSync, cross the object's stub and the live socket, and replay without `new`.
 */
export const TutorEvent = Schema.TaggedUnion({
  Enrolled: { courseId: CourseId, title: Schema.String, version: CourseVersion, skills: Schema.Array(SkillSeed) },
  SessionStarted: { session: SessionHandle, courseId: CourseId },
  SessionEnded: { session: SessionHandle, courseId: CourseId, summary: PayloadRef },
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
    question: PayloadRef,
    answer: PayloadRef
  },
  CheckVoided: { checkId: EventId, courseId: CourseId, skillId: SkillId },
  LevelChanged: {
    courseId: CourseId,
    skillId: SkillId,
    from: Level,
    to: Level,
    reason: Schema.Literals(["placement", "requested", "learner"])
  },
  MisconceptionNoted: { courseId: CourseId, skillId: SkillId, code: MisconceptionCode, text: PayloadRef },
  BeatShown: { beatId: BeatId, session: SessionHandle, courseId: CourseId, skillId: SkillId },
  AnswerGiven: {
    beatId: BeatId,
    session: SessionHandle,
    courseId: CourseId,
    skillId: SkillId,
    text: Schema.NullOr(PayloadRef),
    picked: Schema.Array(Schema.String)
  }
})
export type TutorEvent = typeof TutorEvent.Type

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

export const EVENT_SCHEMA_VERSION = 1
