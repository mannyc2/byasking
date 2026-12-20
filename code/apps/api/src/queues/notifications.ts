import {
  Array as Arr,
  Clock,
  Context,
  DateTime,
  Effect,
  ErrorReporter,
  Layer,
  Option,
  Redacted,
  Schedule,
  Schema,
  type Stream
} from "effect"
import { Mac } from "effect/crypto"
import * as Base64 from "effect/encoding/Base64"
import { FetchHttpClient, HttpClient, HttpClientError, HttpClientRequest } from "effect/http"
import { NotificationEndpoint, NotificationFailed, NotificationRouter, ReviewDue } from "@tutor/core"
import type { LearnerId } from "@tutor/domain"
import { WorkerConfig } from "../config.ts"
import { Mailer, reviewsDueMail } from "../mail.ts"
import type { KvBackend } from "../oauthStore.ts"
import { LearnerContacts } from "../services.ts"
import { siteOrigin } from "../site.ts"
import { decodeBatch, type QueueMessage } from "./messages.ts"

/** Webhook endpoints by learner, and the keys of reminders already sent. */
export class NotificationStore extends Context.Service<NotificationStore, KvBackend>()(
  "@tutor/api/queues/notifications/NotificationStore"
) {}

const StoredEndpoint = Schema.fromJsonString(NotificationEndpoint)
const endpointKey = (learnerId: LearnerId) => `endpoint:${learnerId}`
/** How long one delivery may take, its own retries included. A longer outage waits for the queue's next delivery. */
const DELIVER_WITHIN = "15 seconds"
/** How many of a batch's reminders go out at once, so one slow endpoint doesn't hold up the rest. */
const AT_ONCE = 5
/** Longer than the queue can keep retrying one message. */
const REMEMBER_SENT_SECONDS = 14 * 86_400

const utf8 = (text: string) => new TextEncoder().encode(text)
const encodeDueEvent = Schema.encodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      type: Schema.Literal("reviews.due"),
      dueAt: Schema.DateTimeUtcFromString,
      dueCount: Schema.Int
    })
  )
)

/**
 * Posts an event to a learner's endpoint, signed the Standard Webhooks way: HMAC-SHA256 over `id.timestamp.body`. The id
 * is the job's own key, so a receiver that gets an event twice can tell.
 */
export class McpEventWebhook extends Context.Service<
  McpEventWebhook,
  {
    readonly deliver: (endpoint: NotificationEndpoint, due: ReviewDue) => Effect.Effect<void, NotificationFailed>
  }
>()("@tutor/api/queues/notifications/McpEventWebhook") {
  static readonly layer = Layer.effect(
    this,
    Effect.gen(function* () {
      const mac = yield* Mac.Mac
      const client = (yield* HttpClient.HttpClient).pipe(
        HttpClient.filterStatusOk,
        HttpClient.retryTransient({
          times: 3,
          // An endpoint that asks for a longer wait than this delivery has gets it from the queue's own retry.
          schedule: Schedule.exponential("200 millis").pipe(Schedule.while(HttpClient.retryAfterAtMost("5 seconds")))
        })
      )
      return {
        deliver: Effect.fn("McpEventWebhook.deliver")(
          function* (endpoint, due) {
            const timestamp = String(Math.floor((yield* Clock.currentTimeMillis) / 1000))
            const body = yield* Effect.orDie(
              encodeDueEvent({ type: "reviews.due", dueAt: due.dueAt, dueCount: due.dueCount })
            )
            const key = yield* Mac.key(Mac.hmacSha256, utf8(Redacted.value(endpoint.secret)))
            const tag = yield* mac.sign(key, utf8(`${due.dedupeKey}.${timestamp}.${body}`))
            yield* client.execute(
              HttpClientRequest.post(endpoint.url).pipe(
                HttpClientRequest.setHeaders({
                  "webhook-id": due.dedupeKey,
                  "webhook-timestamp": timestamp,
                  "webhook-signature": `v1,${Base64.encode(tag)}`
                }),
                HttpClientRequest.bodyText(body, "application/json")
              )
            )
          },
          Effect.scoped,
          Effect.timeout(DELIVER_WITHIN),
          // A redirect would carry the signed event somewhere the learner never registered.
          Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }),
          Effect.mapError((cause) => new NotificationFailed({ channel: "webhook", cause }))
        )
      }
    })
  )
}

/** The endpoint answered 410 Gone, which says it is never coming back. */
const isGone = ({ cause }: NotificationFailed) =>
  HttpClientError.isHttpClientError(cause) && cause.response?.status === 410

/**
 * Sends a reminder to the learner's webhook if they have one, and by email if they don't or it can't be reached. An
 * endpoint that says it is gone is forgotten, so the next reminder goes straight to email.
 */
export const notificationRouter = Layer.effect(
  NotificationRouter,
  Effect.gen(function* () {
    const store = yield* NotificationStore
    const webhook = yield* McpEventWebhook
    const contacts = yield* LearnerContacts
    const mailer = yield* Mailer
    const { domain, stage } = yield* WorkerConfig

    const byEmail = Effect.fnUntraced(function* (due: ReviewDue) {
      const email = yield* contacts.emailOf(due.learnerId)
      // No address means the account is gone, and so is the reason to write.
      if (Option.isNone(email)) return
      yield* mailer
        .send(reviewsDueMail(email.value, due.dueCount, siteOrigin(domain, stage)))
        .pipe(Effect.mapError((cause) => new NotificationFailed({ channel: "email", cause })))
    })

    return {
      dispatchDue: Effect.fn("NotificationRouter.dispatchDue")(function* (due) {
        const stored = yield* store.get(endpointKey(due.learnerId))
        const endpoint = Schema.decodeUnknownOption(StoredEndpoint)(stored)
        if (Option.isNone(endpoint)) return yield* byEmail(due)
        yield* webhook
          .deliver(endpoint.value, due)
          .pipe(
            Effect.catch((error) =>
              Effect.logWarning("Webhook failed, sending email", error).pipe(
                Effect.andThen(isGone(error) ? store.delete(endpointKey(due.learnerId)) : Effect.void),
                Effect.andThen(byEmail(due))
              )
            )
          )
      }),
      registerEndpoint: Effect.fn("NotificationRouter.registerEndpoint")((learnerId, endpoint) =>
        store.put(endpointKey(learnerId), Schema.encodeSync(StoredEndpoint)(endpoint))
      ),
      disableEndpoint: Effect.fn("NotificationRouter.disableEndpoint")((learnerId) =>
        store.delete(endpointKey(learnerId))
      )
    }
  })
)

/**
 * Sends each reminder once. The queue may deliver a job again, so a sent job's key is remembered and a repeat is only
 * acknowledged. Jobs succeed and retry one by one: a failed one comes back without the rest being sent twice. Several go
 * out at once, and copies of the same job in one batch follow each other, so the second sees that the first was sent.
 */
export const NotificationsConsumer = Effect.fn("NotificationsConsumer")(function* (
  messages: Stream.Stream<QueueMessage>
) {
  const store = yield* NotificationStore
  const router = yield* NotificationRouter

  const send = Effect.fnUntraced(function* (due: ReviewDue) {
    const sentKey = `sent:${due.dedupeKey}`
    if ((yield* store.get(sentKey)) !== null) return
    yield* router.dispatchDue(due)
    yield* store.put(sentKey, DateTime.formatIso(yield* DateTime.now), { expirationTtl: REMEMBER_SENT_SECONDS })
  })

  const jobs = Object.values(Arr.groupBy(yield* decodeBatch(ReviewDue, messages), ({ value }) => value.dedupeKey))
  yield* Effect.forEach(
    jobs,
    Effect.forEach(
      ({ message, value: due }) =>
        send(due).pipe(
          Effect.andThen(Effect.sync(message.ack)),
          Effect.catchCause((cause) => Effect.andThen(ErrorReporter.report(cause), Effect.sync(message.retry)))
        ),
      { discard: true }
    ),
    { concurrency: AT_ONCE, discard: true }
  )
})
