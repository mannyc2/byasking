import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { Base64 } from "effect/encoding"
import { TestClock } from "effect/testing"
import { canPlayAudio, makeWebAudioPlayer, type WebAudio, WebAudioPlayer } from "../src/audioWeb.ts"
import { AudioPlayer, makeStageClock, type NarrationTrack } from "../src/index.ts"

describe("the browser's player", () => {
  const track: NarrationTrack = {
    audioBase64: Base64.encode("a sound"),
    durationMs: 261,
    wordTimings: [],
    cacheKey: "k"
  }
  const fake = (refuses = false) => {
    const audio: { -readonly [K in keyof WebAudio]: WebAudio[K] } & { playing: boolean } = {
      src: "",
      currentTime: 0,
      playbackRate: 1,
      muted: false,
      preservesPitch: false,
      ended: false,
      playing: false,
      play: () => {
        audio.playing = !refuses
        return refuses ? Promise.reject(new DOMException("press first", "NotAllowedError")) : Promise.resolve()
      },
      pause: () => void (audio.playing = false),
      load: () => void (audio.playbackRate = 1),
      removeAttribute: () => void (audio.src = "")
    }
    const urls: Array<string> = []
    const options = {
      element: () => audio,
      urls: {
        make: (_: Uint8Array, type: string) => {
          urls.push(`blob:${type}`)
          return `blob:${urls.length}`
        },
        release: (url: string) => void urls.push(`released ${url}`)
      }
    }
    return { audio, options, urls }
  }

  it.effect("plays a track from its bytes, and lets go of them after", () => {
    const { audio, options, urls } = fake()
    return Effect.gen(function* () {
      yield* Effect.scoped(
        Effect.gen(function* () {
          const player = yield* makeWebAudioPlayer(options)
          yield* player.setPlaybackRate(1.5)
          yield* player.load(track)
          expect(audio).toMatchObject({ src: "blob:1", playbackRate: 1.5, preservesPitch: true })
          yield* player.play
          yield* player.seek(120)
          expect(audio).toMatchObject({ playing: true, currentTime: 0.12 })
          expect(yield* player.currentTimeMs).toBe(120)
          audio.ended = true
          expect(yield* player.currentTimeMs).toBe(261)
          yield* player.load({ ...track, audioBase64: "AAAA", mimeType: "audio/wav" })
          expect(urls).toEqual(["blob:audio/mpeg", "released blob:1", "blob:audio/wav"])
        })
      )
      expect(audio).toMatchObject({ src: "", playing: false })
      expect(urls.at(-1)).toBe("released blob:3")
    })
  })

  it.effect("goes on in silence until a press lets it play", () => {
    const { options } = fake(true)
    return Effect.gen(function* () {
      const script = { words: track.wordTimings, cues: [], durationMs: 261 }
      const clock = yield* makeStageClock({ timeline: script, track })
      yield* clock.play
      yield* TestClock.adjust(100)
      expect(yield* clock.state).toMatchObject({ status: "playing", positionMs: 100 })
    }).pipe(Effect.provide(WebAudioPlayer.layer(options)))
  })

  it.effect("is silence where there's nothing to play with", () =>
    Effect.gen(function* () {
      expect(canPlayAudio()).toBe(false)
      const player = yield* AudioPlayer
      yield* player.play
      yield* TestClock.adjust(500)
      expect(yield* player.currentTimeMs).toBe(500)
    }).pipe(Effect.provide(WebAudioPlayer.layer()))
  )
})
