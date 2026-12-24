import { Duration, Schema } from "effect"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import * as Domain from "@tutor/domain"
import { Refusal, TokenId } from "@tutor/domain"
import { Scope } from "./principal.ts"

/** The caller's token doesn't reach this far. MCP hides such a tool; HTTP has to answer. */
export class ScopeMissing extends Refusal<ScopeMissing, { readonly brand: unique symbol }>()(
  "ScopeMissing",
  { needed: Scope },
  ({ needed }) =>
    `This call needs the ${needed} scope. The token it came with doesn't have it. Fix: ask the learner to connect again and grant ${needed}.`
) {}

/** Nobody is signed in, or the token they sent no longer stands. */
export class SignedOut extends Refusal<SignedOut, { readonly brand: unique symbol }>()(
  "SignedOut",
  {},
  () =>
    "Nobody is signed in. This call came with no sign-in, or with one that has ended. Fix: sign in and send it again."
) {}

/** The sign-in cookie came from another site's page, where it doesn't count. */
export class CrossOrigin extends Refusal<CrossOrigin, { readonly brand: unique symbol }>()(
  "CrossOrigin",
  {},
  () =>
    "This call didn't come from the tutor's own pages. A sign-in cookie only counts there. Fix: open the page on the tutor's site."
) {}

/** How recent a sign-in has to be before the account's most serious changes go through. */
export const STEP_UP_MAX_AGE = Duration.minutes(10)

/**
 * Why the learner has to sign in again: minting a token, deleting the account, changing their model key, or letting
 * something else manage their account. The settings page says which.
 */
export const StepUpReason = Schema.Literals(["token", "delete", "key", "manage"])
export type StepUpReason = typeof StepUpReason.Type

export class StepUpRequired extends Refusal<StepUpRequired, { readonly brand: unique symbol }>()(
  "StepUpRequired",
  { reason: StepUpReason, maxAgeSeconds: Schema.Int },
  () => "Sign in again to do this: it needs a sign-in from the last 10 minutes."
) {}

/** No personal token of the learner's has that id, or it was revoked already. */
export class UnknownToken extends Refusal<UnknownToken, { readonly brand: unique symbol }>()(
  "UnknownToken",
  { tokenId: TokenId },
  () => "There is no such token. It may have been revoked already. Fix: read the list of tokens again."
) {}

/** No connected agent of the learner's has that id, or it was let out already. */
export class UnknownGrant extends Refusal<UnknownGrant, { readonly brand: unique symbol }>()(
  "UnknownGrant",
  { grantId: Schema.String },
  () => "There is no such connected agent. It may have been let out already. Fix: read the list of agents again."
) {}

/** The learner's account isn't there any longer. */
export class AccountGone extends Refusal<AccountGone, { readonly brand: unique symbol }>()(
  "AccountGone",
  {},
  () => "There's no account here any longer. It was deleted. Fix: sign in to start a new one."
) {}

/** No device is waiting with that code: it was mistyped, it expired, or the device is in already. */
export class UnknownDeviceCode extends Refusal<UnknownDeviceCode, { readonly brand: unique symbol }>()(
  "UnknownDeviceCode",
  {},
  () => "That code isn't waiting for approval. Codes last ten minutes. Fix: check it, or start again on the device."
) {}

const notFound = HttpApiSchema.status(404)
const forbidden = HttpApiSchema.status(403)
const conflict = HttpApiSchema.status(409)
const unprocessable = HttpApiSchema.status(422)

/** Every failure a contract can declare, with the HTTP status it answers as. */
export const Declared = {
  UnknownCourse: Domain.UnknownCourse.pipe(notFound),
  UnknownSkill: Domain.UnknownSkill.pipe(notFound),
  UnknownCheck: Domain.UnknownCheck.pipe(notFound),
  UnknownJob: Domain.UnknownJob.pipe(notFound),
  UnknownToken: UnknownToken.pipe(notFound),
  UnknownGrant: UnknownGrant.pipe(notFound),
  UnknownDeviceCode: UnknownDeviceCode.pipe(notFound),
  AccountGone: AccountGone.pipe(notFound),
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
  QuotaExceeded: Domain.QuotaExceeded.pipe(forbidden),
  SignedOut: SignedOut.pipe(HttpApiSchema.status(401)),
  ScopeMissing: ScopeMissing.pipe(forbidden),
  CrossOrigin: CrossOrigin.pipe(forbidden),
  StepUpRequired: StepUpRequired.pipe(forbidden)
} as const

/** What every write can be refused for before the domain sees it. */
export const writeRefusals = [Declared.IdempotencyConflict, Declared.RateLimited, Declared.QuotaExceeded] as const
