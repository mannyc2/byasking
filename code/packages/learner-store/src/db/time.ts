import { DateTime, Effect, Option } from "effect"

/** Now, as stored: epoch milliseconds from the Clock. */
export const nowMs: Effect.Effect<number> = Effect.map(DateTime.now, DateTime.toEpochMillis)

export const utc = (ms: number): DateTime.Utc => DateTime.makeUnsafe(ms)

export const utcOption = (ms: number | null): Option.Option<DateTime.Utc> => Option.map(Option.fromNullishOr(ms), utc)
