import { Clock, Context, type Duration, Effect } from "effect"

/**
 * The machine's clock, which can be set to run behind. The seed starts two weeks back and catches up as it goes, so
 * reviews have really fallen due and a sign-in, a session or a check is as old as it says.
 */
export const makeDevClock = (now: Clock.Clock) => {
  const late = { millis: 0 }
  const millis = () => now.currentTimeMillisUnsafe() - late.millis
  const nanos = () => now.currentTimeNanosUnsafe() - BigInt(late.millis) * 1_000_000n
  const clock: Clock.Clock = {
    currentTimeMillisUnsafe: millis,
    currentTimeMillis: Effect.sync(millis),
    currentTimeNanosUnsafe: nanos,
    currentTimeNanos: Effect.sync(nanos),
    monotonicTimeNanosUnsafe: () => now.monotonicTimeNanosUnsafe(),
    monotonicTimeNanos: now.monotonicTimeNanos,
    sleep: (duration: Duration.Duration) => now.sleep(duration)
  }
  return {
    context: Context.make(Clock.Clock, clock),
    /** Runs this far behind the machine's clock from now on. Zero is the machine's own time. */
    runBehind: (by: number) => Effect.sync(() => void (late.millis = by))
  }
}
export type DevClock = ReturnType<typeof makeDevClock>
