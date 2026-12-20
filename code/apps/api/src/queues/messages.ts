import { Cause, Effect, ErrorReporter, Result, Schema, Stream } from "effect"

/** The part of a Cloudflare queue message the consumers use. The first of `ack` and `retry` to be called wins. */
export interface QueueMessage {
  readonly id: string
  readonly body: unknown
  /** How many times it has been delivered, this one included. */
  readonly attempts: number
  readonly ack: () => void
  readonly retry: () => void
}

export class UnreadableMessage extends Schema.TaggedError<UnreadableMessage, { readonly brand: unique symbol }>()(
  "UnreadableMessage",
  {
    messageId: Schema.String,
    cause: Schema.Defect()
  }
) {
  override get message() {
    return `Queue message ${this.messageId} doesn't match its schema`
  }
}

/**
 * Reads a batch. A message that doesn't decode is reported and sent back on its own, so it ends in the dead-letter
 * queue without holding up the messages beside it.
 */
export const decodeBatch = Effect.fn("decodeBatch")(function* <A, I>(
  schema: Schema.Codec<A, I>,
  messages: Stream.Stream<QueueMessage>
) {
  const decode = Schema.decodeUnknownResult(schema)
  const readable: Array<{ readonly message: QueueMessage; readonly value: A }> = []
  for (const message of yield* Stream.runCollect(messages)) {
    const decoded = decode(message.body)
    if (Result.isSuccess(decoded)) {
      readable.push({ message, value: decoded.success })
    } else {
      yield* ErrorReporter.report(Cause.fail(new UnreadableMessage({ messageId: message.id, cause: decoded.failure })))
      message.retry()
    }
  }
  return readable
})
