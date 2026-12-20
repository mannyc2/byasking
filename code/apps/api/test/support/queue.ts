import { Stream } from "effect"
import type { QueueMessage } from "../../src/queues/messages.ts"

/** A batch of queue messages that records what became of each. The first of ack and retry wins, as on Cloudflare. */
export const batchOf = (bodies: ReadonlyArray<unknown>) => {
  const settled: Record<string, "ack" | "retry"> = {}
  const messages = bodies.map((body, i): QueueMessage => {
    const id = `m${i + 1}`
    return {
      id,
      body,
      attempts: 1,
      ack: () => void (settled[id] ??= "ack"),
      retry: () => void (settled[id] ??= "retry")
    }
  })
  return { stream: Stream.fromIterable(messages), settled }
}
