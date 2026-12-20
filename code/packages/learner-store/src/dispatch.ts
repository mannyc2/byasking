import { Context, Effect, ErrorReporter, Schema } from "effect"
import { AnalyticsFact } from "@tutor/domain"
import { ReviewDue } from "@tutor/core"
import type { OutboxMessage } from "./repos/outbox.ts"

/** A queue refused a batch. The rows stay pending and the next alarm sends them again. */
export class OutboxDispatchFailed extends Schema.TaggedError<OutboxDispatchFailed, { readonly brand: unique symbol }>()(
  "OutboxDispatchFailed",
  {
    channel: Schema.Literals(["notification", "analytics"]),
    reason: Schema.String
  }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `The ${this.channel} queue refused a batch: ${this.reason}. The rows stay pending for the next alarm.`
  }
}

export interface QueueSenders {
  /** The `NotificationsQueue` producer. */
  readonly notifications: (batch: ReadonlyArray<typeof ReviewDue.Encoded>) => Effect.Effect<void, OutboxDispatchFailed>
  /** The `AnalyticsQueue` producer, consumed by the `AnalyticsSink`. */
  readonly analytics: (batch: ReadonlyArray<typeof AnalyticsFact.Encoded>) => Effect.Effect<void, OutboxDispatchFailed>
}

const encodeReminder = Schema.encodeEffect(ReviewDue)
const encodeFact = Schema.encodeEffect(AnalyticsFact)

/**
 * Where the alarm sends the outbox. The Learner object requires it and its host Worker provides it, bound to the
 * notifications and analytics queues.
 */
export class OutboxDispatcher extends Context.Service<
  OutboxDispatcher,
  {
    /** Sends one batch: the caller keeps it within what a queue takes, see `queueBatches`. */
    readonly send: (messages: ReadonlyArray<OutboxMessage>) => Effect.Effect<void, OutboxDispatchFailed>
  }
>()("@tutor/learner-store/dispatch/OutboxDispatcher") {
  /** Splits a batch by channel and sends each part, encoded, to its queue in one call. */
  static readonly fromQueues = (queues: QueueSenders): OutboxDispatcher["Service"] =>
    OutboxDispatcher.of({
      send: Effect.fn("OutboxDispatcher.send")(function* (messages) {
        const reminders = yield* Effect.forEach(
          messages.flatMap((m) => (m.channel === "notification" ? [m] : [])),
          (m) => encodeReminder(m.reminder).pipe(Effect.orDie)
        )
        const facts = yield* Effect.forEach(
          messages.flatMap((m) => (m.channel === "analytics" ? [m] : [])),
          (m) => encodeFact(m.fact).pipe(Effect.orDie)
        )
        if (reminders.length > 0) yield* queues.notifications(reminders)
        if (facts.length > 0) yield* queues.analytics(facts)
      })
    })
}
