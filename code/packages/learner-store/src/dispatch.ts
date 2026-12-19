import { Context, Effect, ErrorReporter, Schema } from "effect"
import type { OutboxMessage } from "./repos/outbox.ts"
import { AnalyticsFact, ReviewDue } from "./v3Bridge.ts"

/** A queue refused a batch. The rows stay pending and the next alarm sends them again. */
export class OutboxDispatchFailed extends Schema.TaggedError<OutboxDispatchFailed>()("OutboxDispatchFailed", {
  channel: Schema.Literals(["notification", "analytics"]),
  reason: Schema.String
}) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `The ${this.channel} queue refused a batch: ${this.reason}. The rows stay pending for the next alarm.`
  }
}

/** A message as it goes on a queue: the Schema-encoded payload and the key its consumer dedupes on. */
export const ReviewDueMessage = Schema.Struct({ dedupeKey: Schema.String, body: ReviewDue })
export const AnalyticsFactMessage = Schema.Struct({ dedupeKey: Schema.String, body: AnalyticsFact })

export interface QueueSenders {
  /** The `NotificationsQueue` producer. */
  readonly notifications: (batch: ReadonlyArray<typeof ReviewDueMessage.Encoded>) => Effect.Effect<void, OutboxDispatchFailed>
  /** The `AnalyticsQueue` producer, consumed by the `AnalyticsSink`. */
  readonly analytics: (batch: ReadonlyArray<typeof AnalyticsFactMessage.Encoded>) => Effect.Effect<void, OutboxDispatchFailed>
}

const encodeReminder = Schema.encodeEffect(ReviewDueMessage)
const encodeFact = Schema.encodeEffect(AnalyticsFactMessage)

/**
 * Where the alarm sends the outbox. The Learner object requires it and its host Worker provides it, bound to the
 * notifications and analytics queues.
 */
export class OutboxDispatcher extends Context.Service<OutboxDispatcher, {
  readonly send: (messages: ReadonlyArray<OutboxMessage>) => Effect.Effect<void, OutboxDispatchFailed>
}>()("tutor/learner-store/OutboxDispatcher") {
  /** Splits a batch by channel and sends each part, encoded, to its queue. */
  static readonly fromQueues = (queues: QueueSenders): OutboxDispatcher["Service"] =>
    OutboxDispatcher.of({
      send: Effect.fn("OutboxDispatcher.send")(function*(messages) {
        const reminders = yield* Effect.forEach(
          messages.flatMap((m) => (m.channel === "notification" ? [m] : [])),
          (m) => encodeReminder({ dedupeKey: m.dedupeKey, body: m.reminder }).pipe(Effect.orDie)
        )
        const facts = yield* Effect.forEach(
          messages.flatMap((m) => (m.channel === "analytics" ? [m] : [])),
          (m) => encodeFact({ dedupeKey: m.dedupeKey, body: m.fact }).pipe(Effect.orDie)
        )
        if (reminders.length > 0) yield* queues.notifications(reminders)
        if (facts.length > 0) yield* queues.analytics(facts)
      })
    })
}
