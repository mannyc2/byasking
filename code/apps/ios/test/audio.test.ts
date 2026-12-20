import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { type NarrationTrack, stageTimeline } from "@tutor/media"
import { Effect, Layer, Ref } from "effect"
import { TestClock } from "effect/testing"
import { Play, TestHost } from "effect/ui/testing"
import { NarrationBarComponent } from "../src/screens/session/narration.ts"
import { type AudioCall, AudioLog, type AudioModule, findAudio, modulePlayer, uriOf } from "../src/services/audio.ts"
import { button, named } from "./support/phone.ts"

/** Six words, half a second each, in two captions. */
const wordTimings = ["one", "two", "three.", "four", "five", "six."].map((word, wordIndex) => ({
  wordIndex,
  word,
  startMs: wordIndex * 500,
  endMs: wordIndex * 500 + 500,
  captionIndex: wordIndex < 3 ? 0 : 1
}))
const timeline = stageTimeline({ captions: ["one two three.", "four five six."] }, { words: wordTimings })
const track: NarrationTrack = {
  audioUrl: "https://cdn.test/voice.mp3",
  durationMs: 3000,
  wordTimings,
  cacheKey: "voice"
}

/** A native module that writes down what it's asked, and refuses what `refuses` names. */
const fakeModule = (refuses: ReadonlyArray<string> = []) => {
  const asked: Array<string> = []
  const answer =
    (name: string) =>
    (...args: ReadonlyArray<unknown>) => {
      asked.push(args.length === 0 ? name : `${name} ${args.join(" ")}`)
      return refuses.includes(name) ? Promise.reject(new Error(`${name} refused`)) : Promise.resolve()
    }
  const module: AudioModule = {
    load: answer("load"),
    play: answer("play"),
    pause: answer("pause"),
    seek: answer("seek"),
    setRate: answer("setRate"),
    setMuted: answer("setMuted"),
    positionMs: () => Promise.resolve(1250)
  }
  return { module, asked }
}

const tap = { x: 0, y: 0 }
const calls = Effect.flatMap(AudioLog, Ref.get)
const tagsOf = (log: ReadonlyArray<AudioCall>) => log.map(({ _tag }) => _tag)
const openBar = (props: { readonly timeline: typeof timeline; readonly track?: NarrationTrack }) =>
  Play.make(NarrationBarComponent, props)

const meter = (play: Effect.Success<ReturnType<typeof openBar>>) =>
  play.root
    .all(named("Place in the narration"))
    .map((node) => (node._tag === "Text" ? undefined : node.props["accessibilityValue"]))
const layer = Layer.mergeAll(TestHost.layer(), TestDevice.layer("ios"), AudioLog.layer)

describe("the phone's player", () => {
  it("is the module the build linked under expo.modules.TutorAudio, or none", () => {
    const { module } = fakeModule()
    expect(findAudio({ expo: { modules: { TutorAudio: module } } })).toBe(module)
    expect(findAudio({ expo: { modules: { TutorAudio: { load: () => {} } } } })).toBeUndefined()
    expect(findAudio({})).toBeUndefined()
  })

  it("loads a track from its address, or its sound as a data URI", () => {
    expect(uriOf(track)).toBe("https://cdn.test/voice.mp3")
    const inline = { durationMs: 10, wordTimings: [], cacheKey: "x", audioBase64: "AAAA", mimeType: "audio/mp4" }
    expect(uriOf(inline)).toBe("data:audio/mp4;base64,AAAA")
    expect(uriOf({ durationMs: 10, wordTimings: [], cacheKey: "x" })).toBeUndefined()
  })

  it.effect("plays, pauses, seeks and reads its place through the module", () =>
    Effect.gen(function* () {
      const { asked, module } = fakeModule()
      const player = modulePlayer(module)
      yield* player.load(track)
      yield* player.setPlaybackRate(1.5)
      yield* player.setMuted(true)
      yield* player.play
      yield* player.seek(900)
      yield* player.pause
      expect(yield* player.currentTimeMs).toBe(1250)
      expect(asked).toEqual([
        "load https://cdn.test/voice.mp3",
        "setRate 1.5",
        "setMuted true",
        "play",
        "seek 900",
        "pause"
      ])
    })
  )

  it.effect("says a refused play is a PlaybackFailed, and lets a refused pause go", () =>
    Effect.gen(function* () {
      const player = modulePlayer(fakeModule(["play", "pause"]).module)
      const refused = yield* Effect.flip(player.play)
      expect(refused._tag).toBe("PlaybackFailed")
      expect(refused.why).toBe("play refused")
      yield* player.pause
      const silent = yield* Effect.flip(player.load({ durationMs: 10, wordTimings: [], cacheKey: "x" }))
      expect(silent._tag).toBe("PlaybackFailed")
    })
  )
})

describe("NarrationBar on the phone", () => {
  it.effect("plays the voice through the app's player, and keeps the words on its time", () =>
    Effect.gen(function* () {
      const play = yield* openBar({ timeline, track })
      yield* TestHost.settle
      // Ready, and still: nothing plays until the learner presses Play.
      expect(yield* calls).toContainEqual({ _tag: "Load", cacheKey: "voice" })
      expect(tagsOf(yield* calls)).not.toContain("Play")
      yield* play.fire(button("Play"), "press", tap)
      yield* TestHost.settle
      expect(tagsOf(yield* calls)).toContain("Play")
      yield* TestClock.adjust("1 second")
      yield* TestHost.settle
      expect(meter(play)).toEqual([{ text: "0:01 of 0:03" }])
      yield* play.fire(button("Pause"), "press", tap)
      yield* TestHost.settle
      expect(tagsOf(yield* calls).at(-1)).toBe("Pause")
      yield* play.expect(button("Play")).toExist()
    }).pipe(Effect.scoped, Effect.provide(layer))
  )

  it.effect("seeks the player when the learner steps on, and sets its pace", () =>
    Effect.gen(function* () {
      const play = yield* openBar({ timeline, track })
      yield* TestHost.settle
      yield* play.fire(button("On a step"), "press", tap)
      yield* TestHost.settle
      const log = yield* calls
      expect(log.some((call) => call._tag === "Seek")).toBe(true)
      expect(log.some((call) => call._tag === "Rate" && call.rate === 1)).toBe(true)
    }).pipe(Effect.scoped, Effect.provide(layer))
  )

  it.effect("plays a track with no sound in silence, on the same clock", () =>
    Effect.gen(function* () {
      const play = yield* openBar({ timeline })
      yield* play.fire(button("Play"), "press", tap)
      yield* TestClock.adjust("2 seconds")
      yield* TestHost.settle
      expect(meter(play)).toEqual([{ text: "0:02 of 0:03" }])
      yield* play.expect(button("Voice")).toBeAbsent()
    }).pipe(Effect.scoped, Effect.provide(layer))
  )
})
