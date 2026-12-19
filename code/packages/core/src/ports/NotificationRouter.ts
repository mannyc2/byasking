import { Context, type Effect, Schema } from "effect"
import { LearnerId } from "@tutor/domain"
import { Instant } from "../views.ts"

/** A learner has reviews waiting. It says how many and never which, so nothing about a course leaves the store. */
export const ReviewDue = Schema.TaggedStruct("ReviewDue", {
  /** The same on every delivery of one reminder. */
  dedupeKey: Schema.String,
  learnerId: LearnerId,
  dueAt: Instant,
  dueCount: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))
})
export type ReviewDue = typeof ReviewDue.Type

/** A webhook that takes a learner's reminders, and the secret that signs them. */
export const NotificationEndpoint = Schema.Struct({
  url: Schema.String.check(Schema.isPattern(/^https:\/\//u)),
  secret: Schema.RedactedFromValue(Schema.String)
})
export type NotificationEndpoint = typeof NotificationEndpoint.Type

export class NotificationFailed extends Schema.TaggedError<NotificationFailed, { readonly brand: unique symbol }>()(
  "NotificationFailed",
  {
    channel: Schema.Literals(["webhook", "email"]),
    cause: Schema.Defect()
  }
) {}

/** Where reminders go: a learner's webhook when they have one, email otherwise. */
export class NotificationRouter extends Context.Service<
  NotificationRouter,
  {
    readonly dispatchDue: (due: ReviewDue) => Effect.Effect<void, NotificationFailed>
    readonly registerEndpoint: (learnerId: LearnerId, endpoint: NotificationEndpoint) => Effect.Effect<void>
    readonly disableEndpoint: (learnerId: LearnerId) => Effect.Effect<void>
  }
>()("@tutor/core/ports/NotificationRouter") {}
