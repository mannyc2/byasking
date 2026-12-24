/**
 * The tutor's voice on the phone: `@tutor/media`'s `AudioPlayer`, played by a native module when the build links one,
 * and kept in time in silence when it doesn't. React Native has no player of its own, so the module is a port: any
 * that answers these calls with promises will do. The narration bar's deck falls back to silence on any refusal, so a
 * voice that can't play never stops the words.
 */
import { AudioPlayer, makeSilentPlayer, type NarrationTrack, PlaybackFailed, type Player } from "@tutor/media"
import { Context, Effect, Layer, Ref } from "effect"
import { field } from "./storage.ts"

/** What the app asks of a native player. Each call settles once the player has done it. */
export interface AudioModule {
  /** Gets a sound ready from its start: an address, or a `data:` URI. */
  readonly load: (uri: string) => Promise<void>
  readonly play: () => Promise<void>
  readonly pause: () => Promise<void>
  readonly seek: (ms: number) => Promise<void>
  readonly setRate: (rate: number) => Promise<void>
  readonly setMuted: (muted: boolean) => Promise<void>
  readonly positionMs: () => Promise<number>
}

const CALLS = ["load", "play", "pause", "seek", "setRate", "setMuted", "positionMs"] as const

const isAudioModule = (value: unknown): value is AudioModule =>
  CALLS.every((name) => typeof field(value, name) === "function")

/** The native module the build linked under `expo.modules.TutorAudio`, or none. */
export const findAudio = (global: object): AudioModule | undefined => {
  const found = field(field(field(global, "expo"), "modules"), "TutorAudio")
  return isAudioModule(found) ? found : undefined
}

/** Where a track's sound is, as the module takes it. A track without one is never loaded into the module. */
export const uriOf = ({ audioBase64, audioUrl, mimeType }: NarrationTrack): string | undefined =>
  audioUrl ?? (audioBase64 === undefined ? undefined : `data:${mimeType ?? "audio/mpeg"};base64,${audioBase64}`)

/** A player over the module. Loading or playing can be refused; the rest only ever does its best. */
export const modulePlayer = (module: AudioModule): Player<PlaybackFailed> => {
  const refused = (why: unknown) => new PlaybackFailed({ why: why instanceof Error ? why.message : String(why) })
  const must = (call: () => Promise<void>) => Effect.tryPromise({ try: call, catch: refused })
  const tries = (call: () => Promise<void>) => Effect.ignore(must(call))
  return {
    load: (track) => {
      const uri = uriOf(track)
      return uri === undefined ? Effect.fail(refused("the track has no sound")) : must(() => module.load(uri))
    },
    play: must(() => module.play()),
    pause: tries(() => module.pause()),
    seek: (ms) => tries(() => module.seek(ms)),
    setPlaybackRate: (rate) => tries(() => module.setRate(rate)),
    setMuted: (muted) => tries(() => module.setMuted(muted)),
    currentTimeMs: Effect.tryPromise({ try: () => module.positionMs(), catch: () => "NoPosition" as const }).pipe(
      Effect.orElseSucceed(() => 0)
    )
  }
}

/** The phone's player: the linked module, or the silent clock for a build without one. */
export const layerAudio = (module: AudioModule | undefined) =>
  module === undefined ? Layer.effect(AudioPlayer, makeSilentPlayer) : Layer.succeed(AudioPlayer, modulePlayer(module))

/** One thing a test's player was asked to do. */
export type AudioCall =
  | { readonly _tag: "Load"; readonly cacheKey: string }
  | { readonly _tag: "Play" }
  | { readonly _tag: "Pause" }
  | { readonly _tag: "Seek"; readonly ms: number }
  | { readonly _tag: "Rate"; readonly rate: number }
  | { readonly _tag: "Muted"; readonly muted: boolean }

/** What a test's player was asked, in order. It keeps time as the silent clock does, so the words stay on time. */
export class AudioLog extends Context.Service<AudioLog, Ref.Ref<ReadonlyArray<AudioCall>>>()(
  "@tutor/ios/services/audio/AudioLog"
) {
  static readonly layer = Layer.unwrap(
    Effect.gen(function* () {
      const log = yield* Ref.make<ReadonlyArray<AudioCall>>([])
      const clock = yield* makeSilentPlayer
      const note = (call: AudioCall) => Ref.update(log, (calls) => [...calls, call])
      const player: Player<PlaybackFailed> = {
        load: (track) => Effect.andThen(note({ _tag: "Load", cacheKey: track.cacheKey }), clock.load(track)),
        play: Effect.andThen(note({ _tag: "Play" }), clock.play),
        pause: Effect.andThen(note({ _tag: "Pause" }), clock.pause),
        seek: (ms) => Effect.andThen(note({ _tag: "Seek", ms }), clock.seek(ms)),
        setPlaybackRate: (rate) => Effect.andThen(note({ _tag: "Rate", rate }), clock.setPlaybackRate(rate)),
        setMuted: (muted) => note({ _tag: "Muted", muted }),
        currentTimeMs: clock.currentTimeMs
      }
      return Layer.merge(Layer.succeed(AudioLog, log), Layer.succeed(AudioPlayer, player))
    })
  )
}
