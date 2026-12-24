import { Schema, SchemaIssue } from "effect"
import { Refusal } from "./refusal.ts"
import { Level } from "./check.ts"
import { CourseId, CourseVersion, EventId, JobId, SkillId } from "./ids.ts"

// Every refusal the domain can give. Each is a value an agent can act on, so its message reads
// `<what>. <why>. Fix: <step>`, and none is reported as a fault.

export class UnknownSkill extends Refusal<UnknownSkill, { readonly brand: unique symbol }>()(
  "UnknownSkill",
  { skillId: SkillId },
  ({ skillId }) =>
    `No skill "${skillId}" in this course. Skill ids come from the course's map. Fix: call get_course and use one of its skill ids.`
) {}

export class UnknownCourse extends Refusal<UnknownCourse, { readonly brand: unique symbol }>()(
  "UnknownCourse",
  { courseId: CourseId },
  ({ courseId }) =>
    `No course "${courseId}" for this learner. Course ids come from list_courses. Fix: call list_courses, or create_course first.`
) {}

export class UnknownCheck extends Refusal<UnknownCheck, { readonly brand: unique symbol }>()(
  "UnknownCheck",
  { checkId: EventId },
  ({ checkId }) =>
    `No check ${checkId} for this learner. A check's id is the eventId it was recorded with. Fix: call get_skill_history and use one of its checkIds.`
) {}

/** What keeps a raise back: checks it still needs, a jump past the next level, or no level above to go to. */
export const RaiseBlocked = Schema.Literals(["checks_missing", "skips_a_level", "at_top"])
export type RaiseBlocked = typeof RaiseBlocked.Type

export class LevelChangeNotEarned extends Refusal<LevelChangeNotEarned, { readonly brand: unique symbol }>()(
  "LevelChangeNotEarned",
  {
    skillId: SkillId,
    missing: Schema.Array(Schema.String),
    blocked: RaiseBlocked
  },
  (refused) => {
    const missing = refused.missing.join("; ")
    switch (refused.blocked) {
      case "skips_a_level":
        return `That raise skips a level. A raise goes one level at a time. Fix: ${missing} first, then ask for each level after it.`
      case "at_top":
        return `The skill can't go higher: ${missing}. There is no level above it to earn. Fix: leave the level as it is, or lower it when answers show a gap.`
      case "checks_missing":
        return `The raise isn't earned yet. Still missing: ${missing}. Fix: record those checks with record_check, then ask again.`
    }
  }
) {}

export class StaleLevel extends Refusal<StaleLevel, { readonly brand: unique symbol }>()(
  "StaleLevel",
  {
    skillId: SkillId,
    current: Level
  },
  ({ current }) =>
    `The level changed since you read it; it is now ${current}. Another agent or the learner moved it. Fix: decide again from level ${current} and send that as expectedLevel.`
) {}

export class VersionConflict extends Refusal<VersionConflict, { readonly brand: unique symbol }>()(
  "VersionConflict",
  {
    courseId: CourseId,
    currentVersion: CourseVersion
  },
  ({ courseId, currentVersion }) =>
    `Course "${courseId}" is now at version ${currentVersion}. It changed since you read it. Fix: call get_course and send the change again against version ${currentVersion}.`
) {}

export class IdempotencyConflict extends Refusal<IdempotencyConflict, { readonly brand: unique symbol }>()(
  "IdempotencyConflict",
  {
    key: Schema.String
  },
  ({ key }) =>
    `eventId ${key} was already used with different arguments. An eventId names one write. Fix: send a new eventId for a new write; reuse one only to retry the same call.`
) {}

export class TextRejected extends Refusal<TextRejected, { readonly brand: unique symbol }>()(
  "TextRejected",
  {
    field: Schema.String,
    reason: Schema.String
  },
  ({ field, reason }) =>
    `${field} was refused: ${reason}. Stored values are plain, short and well formed. Fix: correct ${field} and send the call again.`
) {}

const issuesOf = SchemaIssue.makeFormatterStandardSchemaV1()

/** What's wrong first with a value that didn't decode: in the field it's in, or in `field`, the whole value's. */
export const textRejected =
  (field: string, otherwise: string) =>
  ({ issue }: Schema.SchemaError): TextRejected => {
    const first = issuesOf(issue).issues[0]
    const path = first?.path?.map((step) => String(typeof step === "object" ? step.key : step)).join(".")
    return new TextRejected({ field: path || field, reason: first?.message ?? otherwise })
  }

/** A count or a wait: a whole number, never below zero. */
export const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

export class RateLimited extends Refusal<RateLimited, { readonly brand: unique symbol }>()(
  "RateLimited",
  {
    retryInSeconds: Count
  },
  ({ retryInSeconds }) =>
    `Too many writes just now. This learner's write rate limit was reached. Fix: wait ${retryInSeconds} seconds, then retry with the same eventId.`
) {}

export class QuotaExceeded extends Refusal<QuotaExceeded, { readonly brand: unique symbol }>()(
  "QuotaExceeded",
  {
    quota: Schema.String,
    limit: Count
  },
  ({ limit, quota }) =>
    `The ${quota} quota of ${limit} is used up. Quotas keep one learner's store bounded. Fix: ask the learner to delete courses they no longer need.`
) {}

export class SessionClosed extends Refusal<SessionClosed, { readonly brand: unique symbol }>()(
  "SessionClosed",
  { session: Schema.String },
  ({ session }) =>
    `Session ${session} isn't open. It ended or was never started here. Fix: call start_session and use its sessionId.`
) {}

export class CoursePinned extends Refusal<CoursePinned, { readonly brand: unique symbol }>()(
  "CoursePinned",
  {
    courseId: CourseId,
    pinned: CourseVersion
  },
  ({ courseId, pinned }) =>
    `Course "${courseId}" is already enrolled at version ${pinned}. A course's map changes only through a new version. Fix: use the existing course, or pick a new courseId.`
) {}

export class InvalidSkillMap extends Refusal<InvalidSkillMap, { readonly brand: unique symbol }>()(
  "InvalidSkillMap",
  {
    problems: Schema.Array(Schema.String)
  },
  ({ problems }) =>
    `The skill map isn't valid: ${problems.join("; ")}. Skills need unique ids and prerequisites that exist, each listed once, with no cycles. Fix: correct the map and send it again with a new eventId.`
) {}

export class UnknownJob extends Refusal<UnknownJob, { readonly brand: unique symbol }>()(
  "UnknownJob",
  {
    jobId: JobId
  },
  ({ jobId }) =>
    `No job ${jobId} for this learner. Finished jobs are kept only for a while. Fix: use the jobId the starting call returned, or start the work again.`
) {}

export class InvalidJobState extends Refusal<InvalidJobState, { readonly brand: unique symbol }>()(
  "InvalidJobState",
  {
    jobId: JobId,
    status: Schema.String
  },
  ({ jobId, status }) =>
    `Job ${jobId} is ${status}. That state doesn't allow this call. Fix: call get_job to see where it stands, and start a new job if you still need one.`
) {}

const ELICITATION_FIX = {
  form: "ask the learner to confirm it on the website's settings page",
  url: "ask the learner to open the website's settings page"
} as const

export class ElicitationUnsupported extends Refusal<ElicitationUnsupported, { readonly brand: unique symbol }>()(
  "ElicitationUnsupported",
  {
    mode: Schema.Literals(["form", "url"])
  },
  ({ mode }) =>
    `This client can't ask the learner directly. It didn't declare ${mode} elicitation. Fix: ${ELICITATION_FIX[mode]}.`
) {}

/**
 * Why a store turned a write away before the domain saw it. Ports fail with this one error;
 * `Effect.unwrapReason("WriteRefused")` gives callers the reason itself.
 */
export class WriteRefused extends Refusal<WriteRefused, { readonly brand: unique symbol }>()(
  "WriteRefused",
  {
    reason: Schema.Union([IdempotencyConflict, RateLimited, QuotaExceeded])
  },
  ({ reason }) => reason.message
) {}
