import { Array as Arr, Context, DateTime, Effect, ErrorReporter, Option, type Stream } from "effect"
import { ReviewDue } from "@tutor/core"
import { WorkerConfig } from "../config.ts"
import { Mailer, reviewsDueMail, UnsubscribeTokens } from "../mail.ts"
import type { KvBackend } from "../oauthStore.ts"
import { LearnerContacts } from "../services.ts"
import { siteOrigin } from "../site.ts"
import { decodeBatch, type QueueMessage } from "./messages.ts"

/** The keys of reminders already sent. */
export class NotificationStore extends Context.Service<NotificationStore, KvBackend>()(
  "@tutor/api/queues/notifications/NotificationStore"
) {}

/** How many of a batch's reminders go out at once, so one slow delivery doesn't hold up the rest. */
const AT_ONCE = 5
/** Longer than the queue can keep retrying one message. */
const REMEMBER_SENT_SECONDS = 14 * 86_400

/**
 * Mails each reminder once, with a link that turns them off. The queue may deliver a job again, so a sent job's key is
 * remembered and a repeat is only acknowledged. Jobs succeed and retry one by one: a failed one comes back without the
 * rest being sent twice. Several go out at once, and copies of the same job in one batch follow each other, so the
 * second sees that the first was sent.
 */
export const NotificationsConsumer = Effect.fn("NotificationsConsumer")(function* (
  messages: Stream.Stream<QueueMessage>
) {
  const store = yield* NotificationStore
  const contacts = yield* LearnerContacts
  const mailer = yield* Mailer
  const unsubscribe = yield* UnsubscribeTokens
  const { domain, stage } = yield* WorkerConfig
  const origin = siteOrigin(domain, stage)

  const send = Effect.fnUntraced(function* ({ dedupeKey, dueCount, learnerId }: ReviewDue) {
    const sentKey = `sent:${dedupeKey}`
    if ((yield* store.get(sentKey)) !== null) return
    const email = yield* contacts.emailOf(learnerId)
    // No address means the account is gone, and so is the reason to write.
    if (Option.isSome(email)) {
      const token = encodeURIComponent(yield* unsubscribe.sign(learnerId))
      const unsubscribeUrl = `${origin}/api/unsubscribe?token=${token}`
      yield* mailer.send(reviewsDueMail(email.value, dueCount, origin, { unsubscribeUrl }))
    }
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
