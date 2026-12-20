/** Cloudflare Queues takes at most 100 messages a batch, and 256 KB with each message's own overhead counted. */
export const MAX_BATCH_MESSAGES = 100
/** Below Cloudflare's cap, to leave room for that overhead. */
export const MAX_BATCH_BYTES = 200_000

const utf8 = new TextEncoder()

/** How many bytes a value takes up as JSON. */
export const jsonBytes = (value: unknown): number => utf8.encode(JSON.stringify(value)).length

/** Splits messages, in order, into batches a queue takes whole. One over the cap by itself goes alone. */
export const queueBatches = <A>(
  messages: ReadonlyArray<A>,
  bytesOf: (message: A) => number
): ReadonlyArray<ReadonlyArray<A>> => {
  const batches: Array<Array<A>> = []
  let bytes = 0
  for (const message of messages) {
    const size = bytesOf(message)
    const last = batches.at(-1)
    if (last === undefined || last.length === MAX_BATCH_MESSAGES || bytes + size > MAX_BATCH_BYTES) {
      batches.push([message])
      bytes = size
    } else {
      last.push(message)
      bytes += size
    }
  }
  return batches
}
