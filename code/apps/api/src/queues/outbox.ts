import * as Cloudflare from "@alchemy.run/cloudflare"
import { Effect, Layer } from "effect"
import { OutboxDispatcher, OutboxDispatchFailed } from "@tutor/learner-store"
import { inWorker } from "../bindings.ts"
import { AnalyticsQueue, NotificationsQueue } from "../resources.ts"

/** Where each learner's object sends its outbox: this Worker's two queues. */
export const OutboxQueues = Layer.effect(
  OutboxDispatcher,
  Effect.gen(function* () {
    const notifications = yield* Cloudflare.Queues.WriteQueue(yield* NotificationsQueue)
    const analytics = yield* Cloudflare.Queues.WriteQueue(yield* AnalyticsQueue)
    const sendTo =
      (channel: OutboxDispatchFailed["channel"], queue: typeof analytics) => (batch: ReadonlyArray<unknown>) =>
        queue.sendBatch(batch.map((body) => ({ body }))).pipe(
          Effect.mapError((error) => new OutboxDispatchFailed({ channel, reason: error.message })),
          inWorker
        )
    return OutboxDispatcher.fromQueues({
      notifications: sendTo("notification", notifications),
      analytics: sendTo("analytics", analytics)
    })
  })
).pipe(Layer.provide(Cloudflare.Queues.WriteQueueBinding))
