import { Schema } from "effect"

export const LearnerId = Schema.String.pipe(Schema.brand("LearnerId"))
export type LearnerId = typeof LearnerId.Type

export const CourseId = Schema.String.pipe(Schema.brand("CourseId"))
export type CourseId = typeof CourseId.Type

export const CourseVersion = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)).pipe(Schema.brand("CourseVersion"))
export type CourseVersion = typeof CourseVersion.Type

export const SkillId = Schema.String.pipe(Schema.brand("SkillId"))
export type SkillId = typeof SkillId.Type

// Any UUID version (settled 2026-12-16, question 15): order comes from seq, and agents often mint malformed v7s.
export const EventId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("EventId"))
export type EventId = typeof EventId.Type

export const SessionHandle = Schema.String.pipe(Schema.brand("SessionHandle"))
export type SessionHandle = typeof SessionHandle.Type

export const TokenId = Schema.String.pipe(Schema.brand("TokenId"))
export type TokenId = typeof TokenId.Type

/** Who wrote a row: the client and token, never the token itself. */
export const Actor = Schema.Struct({
  client: Schema.String,
  tokenId: TokenId,
  agent: Schema.Literals(["claude_code", "claude_ai", "cursor", "chatgpt", "web", "hosted", "other"])
})
export type Actor = typeof Actor.Type
