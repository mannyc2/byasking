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

/** Hosts that name this machine or a private network: a webhook there would have the server call itself. */
const PRIVATE_HOST =
  /^(?:localhost|.*\.(?:localhost|local|internal)|\[.*\]|0\.|127\.|10\.|169\.254\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/u

/** Why a webhook address can't be used, or true when it can. */
const publicHttps = (url: string): true | string => {
  if (!URL.canParse(url)) return "it is not a URL"
  const { hostname, password, protocol, username } = new URL(url)
  if (protocol !== "https:") return "it is not https"
  if (username !== "" || password !== "") return "it carries a user name or password"
  return (hostname.includes(".") && !PRIVATE_HOST.test(hostname)) || "its host is not a public name"
}

/** A webhook that takes a learner's reminders, and the secret that signs them. */
export const NotificationEndpoint = Schema.Struct({
  url: Schema.String.check(
    Schema.isMaxLength(2048),
    Schema.makeFilter(publicHttps, { description: "a public https URL, without a user name or password" })
  ),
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
