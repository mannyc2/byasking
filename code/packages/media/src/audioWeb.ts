/**
 * The browser's own player behind the `AudioPlayer` port. Import it as `@tutor/media/audioWeb`: it isn't in the
 * package's index, which every host reads. It uses nothing but `<audio>` and object URLs, and looks for both first.
 */
import { Effect, Layer, Result } from "effect"
import { Base64 } from "effect/encoding"
import { AudioPlayer, makeSilentPlayer, PlaybackFailed, type Player } from "./narration/player.ts"
import type { NarrationTrack } from "./narration/track.ts"

/** The part of an `<audio>` element this needs. */
export interface WebAudio {
  src: string
  currentTime: number
  playbackRate: number
  muted: boolean
  preservesPitch: boolean
  readonly ended: boolean
  readonly play: () => Promise<void>
  readonly pause: () => void
  readonly load: () => void
  readonly removeAttribute: (name: string) => void
}

export interface WebAudioOptions {
  /** Makes the element. Left out, it's `new Audio()`. */
  readonly element?: () => WebAudio
  readonly urls?: {
    readonly make: (sound: Uint8Array<ArrayBuffer>, mimeType: string) => string
    readonly release: (url: string) => void
  }
}

/** Whether this host can play a recording at all. A server and an old web view can't. */
export const canPlayAudio = (): boolean =>
  typeof globalThis.Audio === "function" && typeof globalThis.URL?.createObjectURL === "function"

const objectUrls: NonNullable<WebAudioOptions["urls"]> = {
  make: (sound, type) => URL.createObjectURL(new Blob([sound], { type })),
  release: (url) => URL.revokeObjectURL(url)
}

const MP3 = "audio/mpeg"
const nameOf = (cause: unknown): string => (cause instanceof Error ? cause.name : "unknown")

/** One element for as long as its scope lasts. The sound it holds is let go of when the next one comes. */
export const makeWebAudioPlayer = Effect.fn("makeWebAudioPlayer")(function* ({
  element = () => new Audio(),
  urls = objectUrls
}: WebAudioOptions = {}) {
  const audio = yield* Effect.sync(element)
  const held = { url: "", durationMs: 0, rate: 1 }
  const drop = Effect.sync(() => {
    audio.pause()
    audio.removeAttribute("src")
    if (held.url !== "") urls.release(held.url)
    held.url = ""
  })
  yield* Effect.addFinalizer(() => drop)

  const sourceOf = Effect.fnUntraced(function* ({ audioBase64, audioUrl, mimeType = MP3 }: NarrationTrack) {
    if (audioBase64 === undefined) return audioUrl
    const sound = Base64.decode(audioBase64)
    if (Result.isFailure(sound)) return yield* new PlaybackFailed({ why: "the sound isn't base64" })
    held.url = urls.make(new Uint8Array(sound.success), mimeType)
    return held.url
  })

  const player: Player<PlaybackFailed> = {
    load: Effect.fnUntraced(function* (track) {
      yield* drop
      const source = yield* sourceOf(track)
      if (source === undefined) return yield* new PlaybackFailed({ why: "the track has no sound" })
      held.durationMs = track.durationMs
      audio.src = source
      audio.load()
      // Loading puts the speed back to 1.
      audio.preservesPitch = true
      audio.playbackRate = held.rate
    }),
    play: Effect.tryPromise({
      try: () => audio.play(),
      // A browser that waits for a press first says NotAllowedError. One that can't read it says NotSupportedError.
      catch: (cause) => new PlaybackFailed({ why: nameOf(cause) })
    }),
    pause: Effect.sync(() => audio.pause()),
    seek: (ms) =>
      Effect.sync(() => {
        audio.currentTime = ms / 1000
      }),
    setPlaybackRate: (rate) =>
      Effect.sync(() => {
        held.rate = rate
        audio.playbackRate = rate
      }),
    setMuted: (muted) =>
      Effect.sync(() => {
        audio.muted = muted
      }),
    // An MP3's own length can be a few milliseconds off what was counted, so the end is the end.
    currentTimeMs: Effect.sync(() => (audio.ended ? held.durationMs : audio.currentTime * 1000))
  }
  return player
})

/** The browser's player, or silence at the pace of the words where there's nothing to play with. */
export const WebAudioPlayer = {
  layer: (options: WebAudioOptions = {}): Layer.Layer<AudioPlayer> =>
    Layer.effect(
      AudioPlayer,
      Effect.suspend(() =>
        options.element !== undefined || canPlayAudio() ? makeWebAudioPlayer(options) : makeSilentPlayer
      )
    )
}
