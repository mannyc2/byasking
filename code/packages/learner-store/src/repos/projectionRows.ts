import { DateTime, Schema } from "effect"
import {
  Actor,
  Card,
  CheckKind,
  CourseId,
  type CourseState,
  CourseVersion,
  type OpenSession,
  Level,
  MisconceptionCode,
  Outcome,
  PROJECTION_VERSION,
  SessionHandle,
  ShortPlan,
  SkillId,
  type SkillState
} from "@tutor/domain"
import type { enrolments, sessions, skillState } from "../db/schema.ts"
import { utc } from "../db/time.ts"

// The projection as rows, and back. The types hold every field the fold keeps, so a field added to it is a type error
// here until its column exists. Stored text came out of the log, which checked it on its way in.

/** The fold's `Evidence`, as `skill_state.evidence` keeps it. */
const Evidence = Schema.Struct({
  kind: CheckKind,
  outcome: Outcome,
  prompted: Schema.Boolean,
  day: Schema.String,
  at: Schema.DateTimeUtcFromMillis
})
const encodeEvidence = Schema.encodeSync(Schema.Array(Evidence))
const decodeEvidence = Schema.decodeUnknownSync(Schema.Array(Evidence))
const encodeCard = Schema.encodeSync(Card)
const decodeCard = Schema.decodeUnknownSync(Card)
const decodeActor = Schema.decodeUnknownSync(Actor)

const stored = { disableChecks: true } as const
const millis = (at: DateTime.Utc | null) => (at === null ? null : DateTime.toEpochMillis(at))

export const courseRow = (course: CourseState) => ({
  courseId: course.courseId,
  title: course.title,
  version: course.version,
  skillOrder: course.skillOrder,
  lastNextStep: course.lastNextStep,
  lastFocusNext: course.lastFocusNext
})

export const toCourse = (row: typeof enrolments.$inferSelect): CourseState => ({
  courseId: CourseId.make(row.courseId),
  title: row.title,
  version: CourseVersion.make(row.version),
  skillOrder: row.skillOrder.map((id) => SkillId.make(id)),
  lastNextStep: row.lastNextStep === null ? null : ShortPlan.make(row.lastNextStep, stored),
  lastFocusNext: row.lastFocusNext === null ? null : SkillId.make(row.lastFocusNext)
})

export const skillRow = (skill: SkillState) => ({
  courseId: skill.courseId,
  skillId: skill.skillId,
  name: skill.name,
  prerequisites: skill.prerequisites,
  level: skill.level,
  card: encodeCard(skill.card),
  dueAt: millis(skill.card.due),
  lastRatedDay: skill.lastRatedDay,
  evidence: encodeEvidence(skill.evidence),
  lastEvidenceAt: millis(skill.lastEvidenceAt),
  misconceptions: skill.misconceptions,
  version: skill.version,
  projectionVersion: PROJECTION_VERSION
})

export const toSkill = (row: typeof skillState.$inferSelect): SkillState => ({
  courseId: CourseId.make(row.courseId),
  skillId: SkillId.make(row.skillId),
  name: row.name,
  prerequisites: row.prerequisites.map((id) => SkillId.make(id)),
  level: Level.make(row.level),
  card: decodeCard(row.card),
  lastRatedDay: row.lastRatedDay,
  evidence: decodeEvidence(row.evidence),
  lastEvidenceAt: row.lastEvidenceAt === null ? null : utc(row.lastEvidenceAt),
  misconceptions: row.misconceptions.map((code) => MisconceptionCode.make(code, stored)),
  version: row.version
})

export const sessionRow = (open: OpenSession) => ({
  sessionId: open.session,
  courseId: open.courseId,
  tokenId: open.actor.tokenId,
  client: open.actor.client,
  agent: open.actor.agent,
  startedAt: DateTime.toEpochMillis(open.startedAt),
  lastSeenAt: DateTime.toEpochMillis(open.lastSeenAt)
})

export const toOpenSession = (row: typeof sessions.$inferSelect): OpenSession => ({
  session: SessionHandle.make(row.sessionId),
  courseId: CourseId.make(row.courseId),
  actor: decodeActor({ client: row.client, tokenId: row.tokenId, agent: row.agent }),
  startedAt: utc(row.startedAt),
  lastSeenAt: utc(row.lastSeenAt)
})
