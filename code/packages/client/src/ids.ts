/**
 * Ids the app makes for its writes, so the API can tell a retry from a new
 * one. Random bytes come from the system where the runtime has WebCrypto;
 * Hermes may not, and an event id only has to be unlikely to repeat, so
 * Effect's own generator stands in there.
 */
import { EventId } from "@tutor/domain"
import { Effect, Random } from "effect"

const randomBytes = (size: number): Effect.Effect<ReadonlyArray<number>> => {
  const system: Crypto | undefined = Reflect.get(globalThis, "crypto")
  if (typeof system?.getRandomValues === "function") {
    return Effect.sync(() => Array.from(system.getRandomValues(new Uint8Array(size))))
  }
  // Half-open: 256 isn't a byte.
  return Effect.forEach(Array.from({ length: size }), () => Random.nextIntBetween(0, 256, { halfOpen: true }), {
    concurrency: 1
  })
}

const hex = (bytes: ReadonlyArray<number>) => bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("")

/** A version 4 UUID from 16 random bytes. */
export const uuidOf = (bytes: ReadonlyArray<number>) => {
  const marked = bytes.map((byte, i) => (i === 6 ? (byte & 0x0f) | 0x40 : i === 8 ? (byte & 0x3f) | 0x80 : byte))
  const all = hex(marked)
  return [all.slice(0, 8), all.slice(8, 12), all.slice(12, 16), all.slice(16, 20), all.slice(20)].join("-")
}

/** A new id for one write. */
export const newEventId: Effect.Effect<EventId> = Effect.map(randomBytes(16), (bytes) => EventId.make(uuidOf(bytes)))
