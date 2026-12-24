/** What plays a track. The port has no browser in it, so the same clock runs on the web, on a phone and in a test. */
import { Clock, Context, Effect, Layer, Schema } from "effect"
import { isVoiced, type NarrationTrack } from "./track.ts"

/** The device wouldn't play it: the browser waits for a press first, or can't read the sound. */
export class PlaybackFailed extends Schema.TaggedError<PlaybackFailed, { readonly brand: unique symbol }>()(
  "PlaybackFailed",
  { why: Schema.String }
) {
  override get message() {
    return `The voice can't be played here: ${this.why}`
  }
}

export interface Player<E> {
  /** Gets a track ready from its start. The one before it stops. */
  readonly load: (track: NarrationTrack) => Effect.Effect<void, E>
  readonly play: Effect.Effect<void, E>
  readonly pause: Effect.Effect<void>
  readonly seek: (ms: number) => Effect.Effect<void>
  /** 1 is as it was recorded. The pitch stays where it was. */
  readonly setPlaybackRate: (rate: number) => Effect.Effect<void>
  readonly setMuted: (muted: boolean) => Effect.Effect<void>
  /** Where it is in the track, and the track's whole length once it has finished. */
  readonly currentTimeMs: Effect.Effect<number>
}

export class AudioPlayer extends Context.Service<AudioPlayer, Player<PlaybackFailed>>()(
  "@tutor/media/narration/player/AudioPlayer"
) {}

/** A player with nothing to hear, which keeps time as one that has. This is the text clock. */
export const makeSilentPlayer: Effect.Effect<Player<never>> = Effect.sync(() => {
  // Where it was at a moment. From there the time since, at its rate, says where it is.
  const was = { ms: 0, at: 0n, rate: 1, playing: false }
  const positionAt = (now: bigint) => was.ms + (was.playing ? (Number(now - was.at) / 1e6) * was.rate : 0)
  const change = (to: { readonly ms?: number; readonly rate?: number; readonly playing?: boolean }) =>
    Effect.map(Clock.monotonicTimeNanos, (now) => void Object.assign(was, { ms: positionAt(now), at: now }, to))
  return {
    load: () => change({ ms: 0, playing: false }),
    play: change({ playing: true }),
    pause: change({ playing: false }),
    seek: (ms) => change({ ms }),
    setPlaybackRate: (rate) => change({ rate }),
    setMuted: () => Effect.void,
    currentTimeMs: Effect.map(Clock.monotonicTimeNanos, positionAt)
  }
})

export const SilentAudioPlayer = { layer: Layer.effect(AudioPlayer, makeSilentPlayer) }

export interface SteadyPlayer extends Player<never> {
  /** Whether there's a voice to hear now. */
  readonly isVoiced: Effect.Effect<boolean>
}

/**
 * A player that always plays. When a track has no sound, or the device won't play it, the same words go on in silence
 * from where they were. Every press of play tries the voice again, since a press is often what it was waiting for.
 */
export const orSilent = Effect.fnUntraced(function* (voice: Player<PlaybackFailed>) {
  const silent = yield* makeSilentPlayer
  const now = { hasSound: false, voiced: false }
  const place = Effect.suspend(() => (now.voiced ? voice : silent).currentTimeMs)
  const both = (does: (player: Omit<Player<never>, "load" | "play">) => Effect.Effect<void>) =>
    Effect.andThen(does(silent), does(voice))
  const player: SteadyPlayer = {
    load: Effect.fnUntraced(function* (track) {
      yield* both(({ pause }) => pause)
      yield* silent.load(track)
      now.hasSound =
        isVoiced(track) &&
        (yield* voice.load(track).pipe(
          Effect.as(true),
          Effect.catchTag("PlaybackFailed", () => Effect.succeed(false))
        ))
      now.voiced = now.hasSound
    }),
    play: Effect.gen(function* () {
      const from = yield* place
      if (now.hasSound) {
        if (!now.voiced) yield* voice.seek(from)
        now.voiced = yield* voice.play.pipe(
          Effect.as(true),
          Effect.catchTag("PlaybackFailed", () => Effect.succeed(false))
        )
      }
      if (now.voiced) return
      yield* silent.seek(from)
      yield* silent.play
    }),
    pause: both(({ pause }) => pause),
    seek: (ms) => both(({ seek }) => seek(ms)),
    setPlaybackRate: (rate) => both(({ setPlaybackRate }) => setPlaybackRate(rate)),
    setMuted: voice.setMuted,
    currentTimeMs: place,
    isVoiced: Effect.sync(() => now.voiced)
  }
  return player
})
