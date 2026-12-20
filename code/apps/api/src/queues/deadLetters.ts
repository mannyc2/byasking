import { Console, Effect, Stream } from "effect"
import { FailureCounter, failureLine } from "../errorReporter.ts"
import type { QueueMessage } from "./messages.ts"

/** The queues messages end in when every delivery has failed. */
export type DeadLetterQueue = "AnalyticsDeadLetters" | "NotificationsDeadLetters"

/**
 * Says so when messages were given up on, the same two ways any failure is recorded: a line the log alert matches, and a
 * data point the other alert counts. The line names the message and leaves its contents out, because a reminder says who
 * it is for. Finishing acknowledges the batch, so each message is reported once.
 */
export const DeadLetterConsumer = Effect.fn("DeadLetterConsumer")(function* (
  queue: DeadLetterQueue,
  messages: Stream.Stream<QueueMessage>
) {
  const counter = yield* FailureCounter
  const log = yield* Console.Console
  yield* Stream.runForEach(messages, ({ attempts, id }) =>
    Effect.sync(() => {
      log.error(
        failureLine({
          kind: "dead_letter",
          message: "A queue message failed every delivery",
          queue,
          messageId: id,
          attempts
        })
      )
      counter.writeDataPoint({ indexes: ["dlq"], blobs: ["dlq", queue], doubles: [1] })
    })
  )
})
