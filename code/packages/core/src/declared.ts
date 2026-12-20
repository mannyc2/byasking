import { ErrorReporter, Schema } from "effect"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import * as Domain from "@tutor/domain"
import { Scope } from "./principal.ts"

/** The caller's token doesn't reach this far. MCP hides such a tool; HTTP has to answer. */
export class ScopeMissing extends Schema.TaggedError<ScopeMissing, { readonly brand: unique symbol }>()(
  "ScopeMissing",
  { needed: Scope }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `This call needs the ${this.needed} scope. The token it came with doesn't have it. Fix: ask the learner to connect again and grant ${this.needed}.`
  }
}

const notFound = HttpApiSchema.status(404)
const conflict = HttpApiSchema.status(409)
const unprocessable = HttpApiSchema.status(422)

/** Every failure a contract can declare, with the HTTP status it answers as. */
export const Declared = {
  UnknownCourse: Domain.UnknownCourse.pipe(notFound),
  UnknownSkill: Domain.UnknownSkill.pipe(notFound),
  UnknownCheck: Domain.UnknownCheck.pipe(notFound),
  UnknownJob: Domain.UnknownJob.pipe(notFound),
  SessionClosed: Domain.SessionClosed.pipe(conflict),
  StaleLevel: Domain.StaleLevel.pipe(conflict),
  LevelChangeNotEarned: Domain.LevelChangeNotEarned.pipe(conflict),
  CoursePinned: Domain.CoursePinned.pipe(conflict),
  InvalidJobState: Domain.InvalidJobState.pipe(conflict),
  IdempotencyConflict: Domain.IdempotencyConflict.pipe(conflict),
  TextRejected: Domain.TextRejected.pipe(unprocessable),
  InvalidSkillMap: Domain.InvalidSkillMap.pipe(unprocessable),
  ElicitationUnsupported: Domain.ElicitationUnsupported.pipe(unprocessable),
  RateLimited: Domain.RateLimited.pipe(HttpApiSchema.status(429)),
  // 403, not 507: the learner's plan refuses more, the server isn't out of room.
  QuotaExceeded: Domain.QuotaExceeded.pipe(HttpApiSchema.status(403)),
  ScopeMissing: ScopeMissing.pipe(HttpApiSchema.status(403))
} as const

/** What every write can be refused for before the domain sees it. */
export const writeRefusals = [Declared.IdempotencyConflict, Declared.RateLimited, Declared.QuotaExceeded] as const
