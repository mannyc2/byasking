import { ErrorReporter, Schema } from "effect"
import { Level } from "./check.ts"
import { CourseId, CourseVersion, EventId, JobId, SkillId } from "./ids.ts"

// Every refusal the domain can give. Each is a value an agent can act on, so its message reads
// `<what>. <why>. Fix: <step>`, and none is reported as a fault.

export class UnknownSkill extends Schema.TaggedError<UnknownSkill, { readonly brand: unique symbol }>()(
  "UnknownSkill",
  { skillId: SkillId }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `No skill "${this.skillId}" in this course. Skill ids come from the course's map. Fix: call get_course and use one of its skill ids.`
  }
}

export class UnknownCourse extends Schema.TaggedError<UnknownCourse, { readonly brand: unique symbol }>()(
  "UnknownCourse",
  { courseId: CourseId }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `No course "${this.courseId}" for this learner. Course ids come from list_courses. Fix: call list_courses, or create_course first.`
  }
}

export class UnknownCheck extends Schema.TaggedError<UnknownCheck, { readonly brand: unique symbol }>()(
  "UnknownCheck",
  { checkId: EventId }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `No check ${this.checkId} for this learner. A check's id is the eventId it was recorded with. Fix: call get_skill_history and use one of its checkIds.`
  }
}

/** What keeps a raise back: checks it still needs, a jump past the next level, or no level above to go to. */
export const RaiseBlocked = Schema.Literals(["checks_missing", "skips_a_level", "at_top"])
export type RaiseBlocked = typeof RaiseBlocked.Type

export class LevelChangeNotEarned extends Schema.TaggedError<LevelChangeNotEarned, { readonly brand: unique symbol }>()(
  "LevelChangeNotEarned",
  {
    skillId: SkillId,
    missing: Schema.Array(Schema.String),
    blocked: RaiseBlocked
  }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    const missing = this.missing.join("; ")
    switch (this.blocked) {
      case "skips_a_level":
        return `That raise skips a level. A raise goes one level at a time. Fix: ${missing} first, then ask for each level after it.`
      case "at_top":
        return `The skill can't go higher: ${missing}. There is no level above it to earn. Fix: leave the level as it is, or lower it when answers show a gap.`
      case "checks_missing":
        return `The raise isn't earned yet. Still missing: ${missing}. Fix: record those checks with record_check, then ask again.`
    }
  }
}

export class StaleLevel extends Schema.TaggedError<StaleLevel, { readonly brand: unique symbol }>()("StaleLevel", {
  skillId: SkillId,
  current: Level
}) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `The level changed since you read it; it is now ${this.current}. Another agent or the learner moved it. Fix: decide again from level ${this.current} and send that as expectedLevel.`
  }
}

export class VersionConflict extends Schema.TaggedError<VersionConflict, { readonly brand: unique symbol }>()(
  "VersionConflict",
  {
    courseId: CourseId,
    currentVersion: CourseVersion
  }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `Course "${this.courseId}" is now at version ${this.currentVersion}. It changed since you read it. Fix: call get_course and send the change again against version ${this.currentVersion}.`
  }
}

export class IdempotencyConflict extends Schema.TaggedError<IdempotencyConflict, { readonly brand: unique symbol }>()(
  "IdempotencyConflict",
  {
    key: Schema.String
  }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `eventId ${this.key} was already used with different arguments. An eventId names one write. Fix: send a new eventId for a new write; reuse one only to retry the same call.`
  }
}

export class TextRejected extends Schema.TaggedError<TextRejected, { readonly brand: unique symbol }>()(
  "TextRejected",
  {
    field: Schema.String,
    reason: Schema.String
  }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `${this.field} was refused: ${this.reason}. Stored values are plain, short and well formed. Fix: correct ${this.field} and send the call again.`
  }
}

/** A count or a wait: a whole number, never below zero. */
const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

export class RateLimited extends Schema.TaggedError<RateLimited, { readonly brand: unique symbol }>()("RateLimited", {
  retryInSeconds: Count
}) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `Too many writes just now. This learner's write rate limit was reached. Fix: wait ${this.retryInSeconds} seconds, then retry with the same eventId.`
  }
}

export class QuotaExceeded extends Schema.TaggedError<QuotaExceeded, { readonly brand: unique symbol }>()(
  "QuotaExceeded",
  {
    quota: Schema.String,
    limit: Count
  }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `The ${this.quota} quota of ${this.limit} is used up. Quotas keep one learner's store bounded. Fix: ask the learner to delete courses they no longer need.`
  }
}

export class SessionClosed extends Schema.TaggedError<SessionClosed, { readonly brand: unique symbol }>()(
  "SessionClosed",
  { session: Schema.String }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `Session ${this.session} isn't open. It ended or was never started here. Fix: call start_session and use its sessionId.`
  }
}

export class CoursePinned extends Schema.TaggedError<CoursePinned, { readonly brand: unique symbol }>()(
  "CoursePinned",
  {
    courseId: CourseId,
    pinned: CourseVersion
  }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `Course "${this.courseId}" is already enrolled at version ${this.pinned}. A course's map changes only through a new version. Fix: use the existing course, or pick a new courseId.`
  }
}

export class InvalidSkillMap extends Schema.TaggedError<InvalidSkillMap, { readonly brand: unique symbol }>()(
  "InvalidSkillMap",
  {
    problems: Schema.Array(Schema.String)
  }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `The skill map isn't valid: ${this.problems.join("; ")}. Skills need unique ids and prerequisites that exist, each listed once, with no cycles. Fix: correct the map and send it again with a new eventId.`
  }
}

export class UnknownJob extends Schema.TaggedError<UnknownJob, { readonly brand: unique symbol }>()("UnknownJob", {
  jobId: JobId
}) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `No job ${this.jobId} for this learner. Finished jobs are kept only for a while. Fix: use the jobId the starting call returned, or start the work again.`
  }
}

export class InvalidJobState extends Schema.TaggedError<InvalidJobState, { readonly brand: unique symbol }>()(
  "InvalidJobState",
  {
    jobId: JobId,
    status: Schema.String
  }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `Job ${this.jobId} is ${this.status}. That state doesn't allow this call. Fix: call get_job to see where it stands, and start a new job if you still need one.`
  }
}

const ELICITATION_FIX = {
  form: "ask the learner to confirm it on the website's settings page",
  url: "ask the learner to open the website's settings page"
} as const

export class ElicitationUnsupported extends Schema.TaggedError<
  ElicitationUnsupported,
  { readonly brand: unique symbol }
>()("ElicitationUnsupported", {
  mode: Schema.Literals(["form", "url"])
}) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `This client can't ask the learner directly. It didn't declare ${this.mode} elicitation. Fix: ${ELICITATION_FIX[this.mode]}.`
  }
}

/**
 * Why a store turned a write away before the domain saw it. Ports fail with this one error;
 * `Effect.unwrapReason("WriteRefused")` gives callers the reason itself.
 */
export class WriteRefused extends Schema.TaggedError<WriteRefused, { readonly brand: unique symbol }>()(
  "WriteRefused",
  {
    reason: Schema.Union([IdempotencyConflict, RateLimited, QuotaExceeded])
  }
) {
  readonly [ErrorReporter.ignore] = true
  override get message(): string {
    return this.reason.message
  }
}

export type DomainError =
  | UnknownSkill
  | UnknownCourse
  | UnknownCheck
  | LevelChangeNotEarned
  | StaleLevel
  | VersionConflict
  | IdempotencyConflict
  | TextRejected
  | RateLimited
  | QuotaExceeded
  | SessionClosed
  | CoursePinned
  | InvalidSkillMap
  | UnknownJob
  | InvalidJobState
  | ElicitationUnsupported
  | WriteRefused
