/**
 * The clock the stage runs on. Where it is comes from the player: a voice's own place in its recording, or time going
 * by when there's only text. So the words, the marks, the code and the diagram can't drift from what's heard.
 */
import { Context, Effect, FiberHandle, Layer, Semaphore, type Stream, SubscriptionRef } from "effect"
import { AudioPlayer, orSilent } from "../narration/player.ts"
import type { NarrationTrack } from "../narration/track.ts"
import { type ClockOptions, type StageMachine, stageMachine } from "./machine.ts"
import type { PlaybackPace, StageClockState, StageTimeline } from "./schema.ts"

export interface StageClockOptions extends ClockOptions {
  readonly timeline: StageTimeline
  /** The voice, if there is one. */
  readonly track?: NarrationTrack
}

export interface StageClock {
  readonly timeline: StageTimeline
  readonly state: Effect.Effect<StageClockState>
  /** The state now, and each one after it. */
  readonly stateStream: Stream.Stream<StageClockState>
  /** From where it is, or from the start once it has ended. */
  readonly play: Effect.Effect<void>
  readonly pause: Effect.Effect<void>
  readonly seek: (ms: number) => Effect.Effect<void>
  readonly seekToWord: (wordIndex: number) => Effect.Effect<void>
  readonly setPace: (pace: PlaybackPace) => Effect.Effect<void>
  readonly setMuted: (muted: boolean) => Effect.Effect<void>
  readonly setReducedMotion: (reducedMotion: boolean) => Effect.Effect<void>
  readonly stepForward: Effect.Effect<void>
  readonly stepBackward: Effect.Effect<void>
}

/** How often the place is read while nothing else is due, so a scrubber moves evenly. */
export const FRAME_MS = 50

/** How long to wait before looking again: until the next cue, or a frame when that's sooner. */
const waitMs = (machine: StageMachine, { pace, positionMs }: StageClockState): number =>
  Math.max(Math.ceil(Math.min((machine.nextMs(positionMs) - positionMs) / pace, FRAME_MS)), 1)

/** Stops with the scope it's made in, and takes its ticking with it. */
export const makeStageClock = Effect.fn("makeStageClock")(function* ({
  timeline,
  track,
  ...options
}: StageClockOptions) {
  const player = yield* orSilent(yield* AudioPlayer)
  if (track !== undefined) yield* player.load(track)
  const machine = stageMachine(timeline, { voiced: yield* player.isVoiced })
  const ref = yield* SubscriptionRef.make(machine.start(options))
  const ticker = yield* FiberHandle.make()
  const one = yield* Semaphore.make(1)
  const now = SubscriptionRef.get(ref)
  yield* player.setPlaybackRate(options.pace ?? 1)
  yield* player.setMuted(options.muted ?? false)
  yield* Effect.addFinalizer(() => player.pause)

  // Reading the place and moving to it are one thing, so a seek can't land between them and be undone.
  const alone = <A, E, R>(change: Effect.Effect<A, E, R>) => one.withPermit(change)
  const tick = Effect.gen(function* () {
    const positionMs = yield* player.currentTimeMs
    const state = yield* SubscriptionRef.updateAndGet(ref, machine.tick(positionMs))
    if (state.status !== "playing") yield* player.pause
    return state
  }).pipe(alone)
  const ticking = now.pipe(
    Effect.flatMap((state) => Effect.sleep(waitMs(machine, state))),
    Effect.andThen(tick),
    Effect.repeat({ while: ({ status }) => status === "playing" }),
    Effect.asVoid
  )

  /** Moves the state, then has the player do the same. */
  const move = Effect.fnUntraced(function* (to: (state: StageClockState) => StageClockState) {
    const before = yield* now
    const after = to(before)
    if (after.positionMs !== before.positionMs) yield* player.seek(after.positionMs)
    if (after.pace !== before.pace) yield* player.setPlaybackRate(after.pace)
    if (after.muted !== before.muted) yield* player.setMuted(after.muted)
    yield* SubscriptionRef.set(ref, after)
    if (after.status === "playing") {
      if (before.status !== "playing") yield* player.play
      // Started again so it waits for the next cue from here, at this pace.
      yield* FiberHandle.run(ticker, ticking)
    } else if (before.status === "playing") {
      yield* player.pause
      yield* FiberHandle.clear(ticker)
    }
  }, alone)
  /** Where it has got to comes first, so a change made between two ticks starts from there. */
  const moveFromHere = (to: (state: StageClockState) => StageClockState) => Effect.andThen(tick, move(to))

  const clock: StageClock = {
    timeline,
    state: now,
    stateStream: SubscriptionRef.changes(ref),
    play: move(machine.play),
    pause: moveFromHere(machine.pause),
    seek: (ms) => move(machine.seek(ms)),
    seekToWord: (wordIndex) => move(machine.seekToWord(wordIndex)),
    setPace: (pace) => moveFromHere(machine.setPace(pace)),
    setMuted: (muted) => moveFromHere(machine.setMuted(muted)),
    setReducedMotion: (reducedMotion) => moveFromHere(machine.setReducedMotion(reducedMotion)),
    stepForward: moveFromHere(machine.stepForward),
    stepBackward: moveFromHere(machine.stepBackward)
  }
  return clock
})

/** One beat's clock, for whatever is drawn while the beat is up. */
export class StageClockService extends Context.Service<StageClockService, StageClock>()(
  "@tutor/media/clock/stageClock/StageClockService"
) {
  static readonly layer = (options: StageClockOptions): Layer.Layer<StageClockService, never, AudioPlayer> =>
    Layer.effect(StageClockService, makeStageClock(options))
}
