import { Data, Schema } from "effect"

export const LearnerId = Schema.String.pipe(Schema.brand("LearnerId"))
export type LearnerId = typeof LearnerId.Type

export const TokenId = Schema.String.pipe(Schema.brand("TokenId"))
export type TokenId = typeof TokenId.Type

export const CourseId = Schema.String.pipe(Schema.brand("CourseId"))
export type CourseId = typeof CourseId.Type

export const CourseVersion = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)).pipe(Schema.brand("CourseVersion"))
export type CourseVersion = typeof CourseVersion.Type

export const SkillId = Schema.String.pipe(Schema.brand("SkillId"))
export type SkillId = typeof SkillId.Type

// Any UUID version: order comes from seq, and agents often mint malformed v7s.
export const EventId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("EventId"))
export type EventId = typeof EventId.Type

export const SessionHandle = Schema.String.pipe(Schema.brand("SessionHandle"))
export type SessionHandle = typeof SessionHandle.Type

export const DiagramId = Schema.String.pipe(Schema.brand("DiagramId"))
export type DiagramId = typeof DiagramId.Type

export const JobId = Schema.String.pipe(Schema.brand("JobId"))
export type JobId = typeof JobId.Type

/** One turn of a conversation, named by the client that recorded it. */
export const TurnId = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(200)).pipe(Schema.brand("TurnId"))
export type TurnId = typeof TurnId.Type

export const Agent = Schema.Literals(["claude_code", "claude_ai", "cursor", "chatgpt", "web", "hosted", "other"])
export type Agent = typeof Agent.Type

/** Who wrote a row: the client and token, never the token itself. */
export const Actor = Schema.Struct({ client: Schema.String, tokenId: TokenId, agent: Agent })
export type Actor = typeof Actor.Type

/** A skill in a course, compared by value, so it can key a HashMap. */
export class SkillKey extends Data.Class<{ readonly courseId: CourseId; readonly skillId: SkillId }> {}
