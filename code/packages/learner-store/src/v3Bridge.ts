// INTEGRATION: replace with @tutor/domain & @tutor/core exports after merging lane/core
import { ErrorReporter, Schema } from "effect"
import {
  Actor,
  CheckKind,
  Confidence,
  CourseId,
  CourseVersion,
  EventId,
  HintCount,
  LearnerId,
  Level,
  MisconceptionCode,
  Outcome,
  SessionHandle,
  SkillId,
  SkillSeed,
  TokenId
} from "@tutor/domain"
import { Scope as CoreScope } from "@tutor/core"

// The v3 shapes SPEC.md gives Lane 2. Each one here matches that contract field for field, so the swap after the
// merge is an import change.

export const Jurisdiction = Schema.Literals(["g", "e"])
export type Jurisdiction = typeof Jurisdiction.Type

export const DiagramId = Schema.String.pipe(Schema.brand("DiagramId"))
export type DiagramId = typeof DiagramId.Type
export const JobId = Schema.String.pipe(Schema.brand("JobId"))
export type JobId = typeof JobId.Type
export const TurnId = Schema.String.pipe(Schema.brand("TurnId"))
export type TurnId = typeof TurnId.Type

export const ShortPlan = Schema.String.check(Schema.isMinLength(1), Schema.isMaxCodePoints(120))

export const Grader = Schema.TaggedUnion({
  Agent: {},
  Decision: { rule: Schema.String },
  Import: { source: Schema.String }
})
export type Grader = typeof Grader.Type

export const Scope = CoreScope
export type Scope = typeof Scope.Type

export const Agent = Actor.fields.agent
export type Agent = typeof Agent.Type

/** Who is calling. No time zone: that is a learner setting kept in the learner's object. */
export const Principal = Schema.Struct({
  learnerId: LearnerId,
  tokenId: TokenId,
  client: Schema.String,
  agent: Agent,
  scopes: Schema.Array(Scope),
  jurisdiction: Jurisdiction
})
export type Principal = typeof Principal.Type

export const EVENT_SCHEMA_VERSION = 1

export const TutorEvent = Schema.TaggedUnion({
  Enrolled: { courseId: CourseId, title: Schema.String, version: CourseVersion, skills: Schema.Array(SkillSeed) },
  SessionStarted: { session: SessionHandle, courseId: CourseId },
  SessionEnded: {
    session: SessionHandle,
    courseId: CourseId,
    focusNext: Schema.NullOr(SkillId),
    nextStep: Schema.NullOr(ShortPlan)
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
    answerRef: Schema.NullOr(EventId),
    grader: Grader
  },
  CheckVoided: { checkId: EventId, courseId: CourseId, skillId: SkillId },
  LevelChanged: {
    courseId: CourseId,
    skillId: SkillId,
    from: Level,
    to: Level,
    reason: Schema.Literals(["placement", "requested", "learner"])
  },
  DiagramShown: { diagramId: DiagramId, revision: Schema.Int, session: SessionHandle, courseId: CourseId, skillId: SkillId },
  DiagramPatched: { diagramId: DiagramId, revision: Schema.Int, session: SessionHandle, courseId: CourseId },
  BoardActionRecorded: {
    diagramId: DiagramId,
    revision: Schema.Int,
    session: SessionHandle,
    courseId: CourseId,
    skillId: SkillId,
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

/** A pseudonymous fact for analytics: a keyed cohort id instead of the learner, structured codes, no free text. */
const fact = <F extends Schema.Struct.Fields>(fields: F) => ({
  cohortId: Schema.String,
  eventId: EventId,
  occurredAt: Schema.DateTimeUtcFromMillis,
  ...fields
})
export const AnalyticsFact = Schema.TaggedUnion({
  Enrolled: fact({ skillCount: Schema.Int }),
  SessionStarted: fact({}),
  SessionEnded: fact({ planned: Schema.Boolean }),
  CheckRecorded: fact({
    kind: CheckKind,
    outcome: Outcome,
    prompted: Schema.Boolean,
    hintCount: HintCount,
    targetLevel: Level,
    misconceptions: Schema.Array(MisconceptionCode),
    resolvedMisconceptions: Schema.Array(MisconceptionCode),
    grader: Schema.Literals(["Agent", "Decision", "Import"])
  }),
  CheckVoided: fact({}),
  LevelChanged: fact({ from: Level, to: Level, reason: Schema.Literals(["placement", "requested", "learner"]) })
})
export type AnalyticsFact = typeof AnalyticsFact.Type

/** A review reminder, sent through the notifications queue when a course's earliest review falls due. */
export const ReviewDue = Schema.Struct({
  learnerId: LearnerId,
  courseId: CourseId,
  dueAt: Schema.DateTimeUtcFromMillis,
  dueSkills: Schema.Int
})
export type ReviewDue = typeof ReviewDue.Type

/** MCP task statuses. */
export const JobStatus = Schema.Literals(["working", "input_required", "completed", "failed", "cancelled"])
export type JobStatus = typeof JobStatus.Type

export const JobProgress = Schema.Struct({ done: Schema.Number, total: Schema.NullOr(Schema.Number) })
export type JobProgress = typeof JobProgress.Type

export const JobView = Schema.Struct({
  jobId: JobId,
  kind: Schema.String,
  status: JobStatus,
  statusMessage: Schema.NullOr(Schema.String),
  progress: Schema.NullOr(JobProgress),
  ttlMs: Schema.NullOr(Schema.Int),
  result: Schema.NullOr(Schema.Json),
  error: Schema.NullOr(Schema.Json),
  createdAt: Schema.DateTimeUtcFromMillis,
  updatedAt: Schema.DateTimeUtcFromMillis
})
export type JobView = typeof JobView.Type

export const TranscriptTurn = Schema.Struct({
  turnId: TurnId,
  externalSessionId: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(200)),
  courseId: Schema.NullOr(CourseId),
  sessionId: Schema.NullOr(SessionHandle),
  role: Schema.Literals(["learner", "tutor"]),
  text: Schema.String.check(Schema.isMaxCodePoints(8000)),
  source: Schema.String,
  occurredAt: Schema.DateTimeUtcFromMillis
})
export type TranscriptTurn = typeof TranscriptTurn.Type

/** What the live socket tells an open page: something moved, fetch the part that did. */
export const LiveChange = Schema.TaggedUnion({
  ProjectionChanged: { courseId: Schema.NullOr(CourseId), seq: Schema.Int },
  DiagramChanged: { diagramId: DiagramId, courseId: CourseId, revision: Schema.Int },
  JobChanged: { jobId: JobId, status: JobStatus }
})
export type LiveChange = typeof LiveChange.Type

export class UnknownJob extends Schema.TaggedError<UnknownJob>()("UnknownJob", { jobId: JobId }) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `There is no job ${this.jobId}. It never existed or has expired. Fix: start the job again.`
  }
}

export class InvalidJobState extends Schema.TaggedError<InvalidJobState>()("InvalidJobState", {
  jobId: JobId,
  status: JobStatus
}) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `Job ${this.jobId} is ${this.status}. A finished job can't change. Fix: start a new job.`
  }
}
