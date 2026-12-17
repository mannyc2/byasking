import { Schema } from "effect"
import { Level } from "./check.ts"
import { CourseId, CourseVersion, SkillId } from "./ids.ts"

// Every domain error is a Schema.TaggedError: typed over the web API, a readable tool result over MCP.
// The words the agent reads come from `describe` in core, following `<what>. <why>. Fix: <step>`.

export class UnknownSkill extends Schema.TaggedError<UnknownSkill>()("UnknownSkill", { skillId: SkillId }) {}
export class UnknownCourse extends Schema.TaggedError<UnknownCourse>()("UnknownCourse", { courseId: CourseId }) {}
export class LevelChangeNotEarned extends Schema.TaggedError<LevelChangeNotEarned>()("LevelChangeNotEarned", {
  skillId: SkillId,
  missing: Schema.Array(Schema.String)
}) {}
export class StaleLevel extends Schema.TaggedError<StaleLevel>()("StaleLevel", { skillId: SkillId, current: Level }) {}
export class IdempotencyConflict extends Schema.TaggedError<IdempotencyConflict>()("IdempotencyConflict", {
  key: Schema.String
}) {}
export class TextRejected extends Schema.TaggedError<TextRejected>()("TextRejected", {
  field: Schema.String,
  reason: Schema.String
}) {}
export class RateLimited extends Schema.TaggedError<RateLimited>()("RateLimited", { retryInSeconds: Schema.Int }) {}
export class QuotaExceeded extends Schema.TaggedError<QuotaExceeded>()("QuotaExceeded", {
  quota: Schema.String,
  limit: Schema.Int
}) {}
export class SessionClosed extends Schema.TaggedError<SessionClosed>()("SessionClosed", {
  session: Schema.String
}) {}
export class CoursePinned extends Schema.TaggedError<CoursePinned>()("CoursePinned", {
  courseId: CourseId,
  pinned: CourseVersion
}) {}
export class InvalidSkillMap extends Schema.TaggedError<InvalidSkillMap>()("InvalidSkillMap", {
  problems: Schema.Array(Schema.String)
}) {}
export class BeatRejected extends Schema.TaggedError<BeatRejected>()("BeatRejected", {
  problems: Schema.Array(Schema.String)
}) {}
export class NoBeatShowing extends Schema.TaggedError<NoBeatShowing>()("NoBeatShowing", {
  beatId: Schema.String
}) {}
export class AnswerRejected extends Schema.TaggedError<AnswerRejected>()("AnswerRejected", {
  reason: Schema.String
}) {}
