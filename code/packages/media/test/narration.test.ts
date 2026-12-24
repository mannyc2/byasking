import { describe, expect, it } from "@effect/vitest"
import { Cause, Effect, ErrorReporter, Exit, Fiber, Layer, Option } from "effect"
import { Digest } from "effect/crypto"
import { TestClock } from "effect/testing"
import { canPlayAudio, makeWebAudioPlayer, type WebAudio, WebAudioPlayer } from "../src/audioWeb.ts"
import {
  AudioPlayer,
  CloudflareAiTtsNarrator,
  ElevenLabsNarrator,
  isVoiced,
  makeStageClock,
  mp3DurationMs,
  narrate,
  narrateOrRead,
  NarrationCache,
  narrationKey,
  type NarrationTrack,
  Narrator,
  OpenAiTtsNarrator,
  SilentClockNarrator,
  spokenText
} from "../src/index.ts"
import { fakeHttp } from "../../domain/test/fakeHttp.ts"
import { base64Mp3, mp3, soundReply, withVoice } from "./support/voices.ts"

const captions = ["One  step at a time.", "Then [[Meno 82b]] again."]
const read = (voiceId = "alloy", said: ReadonlyArray<string> = captions) =>
  Effect.flatMap(Narrator, ({ synthesize }) => synthesize({ captions: said, voiceId }))
const silence = SilentClockNarrator.layer.pipe(Layer.provide(Digest.layerWebCrypto))
const refused = (status: number, headers: Record<string, string> = {}) =>
  Response.json({ error: "no" }, { status, headers })

describe("spokenText and narrationKey", () => {
  it("says the words and none of the marks around them", () => {
    expect(spokenText(captions)).toBe("One step at a time.\nThen Meno 82b again.")
    expect(spokenText(["", "  "])).toBe("")
    expect(spokenText(["cafe\u0301"])).toBe("caf\u00e9")
  })

  it.effect("has one key for the same words, voice and pace, and another for any change", () =>
    Effect.gen(function* () {
      const base = { text: "a", voiceId: "v", pace: 1 } as const
      const key = yield* narrationKey(base)
      expect(key).toMatch(/^[0-9a-f]{64}$/)
      expect(yield* narrationKey({ ...base })).toBe(key)
      const others = [{ ...base, text: "b" }, { ...base, voiceId: "w" }, { ...base, pace: 1.5 } as const]
      const keys = yield* Effect.forEach(others, narrationKey)
      expect(new Set([key, ...keys]).size).toBe(4)
    }).pipe(Effect.provide(Digest.layerWebCrypto))
  )
})

describe("mp3DurationMs", () => {
  it("counts frames, past a tag and past anything that isn't one", () => {
    expect(mp3DurationMs(mp3(100))).toBe(2612)
    expect(mp3DurationMs(mp3(100, { tag: 300 }))).toBe(2612)
    expect(mp3DurationMs(new Uint8Array([1, 2, 3, ...mp3(10)]))).toBe(261)
    expect(mp3DurationMs(new Uint8Array())).toBe(0)
    expect(mp3DurationMs(new TextEncoder().encode("not a sound"))).toBe(0)
  })
})

describe("SilentClockNarrator", () => {
  it.effect("times the words and has no sound", () =>
    Effect.gen(function* () {
      const track = yield* read()
      expect(isVoiced(track)).toBe(false)
      expect(track.wordTimings).toHaveLength(9)
      expect(track.durationMs).toBe(track.wordTimings.at(-1)?.endMs)
      const narrator = yield* Narrator
      const quick = yield* narrator.synthesize({ captions, voiceId: "alloy", pace: 2 })
      expect(quick.durationMs).toBeCloseTo(track.durationMs / 2, -1)
    }).pipe(Effect.provide(silence))
  )
})

describe("OpenAiTtsNarrator", () => {
  it.effect("asks once for the same words, and fits them to the length of the sound", () => {
    const { layer, requests } = fakeHttp(() => soundReply(200))
    return Effect.gen(function* () {
      const track = yield* read()
      expect(track).toMatchObject({ mimeType: "audio/mpeg", durationMs: 5224, audioBase64: base64Mp3(200) })
      expect(track.wordTimings.at(-1)?.endMs).toBe(5224)
      // Read again, and with other spacing: it's the same thing to say.
      expect((yield* read()).cacheKey).toBe(track.cacheKey)
      yield* read("alloy", ["One step at a   time.", "Then Meno 82b again."])
      expect(requests).toHaveLength(1)
      yield* read("nova")
      expect(requests).toHaveLength(2)
      expect(requests[0]?.url).toBe("https://api.openai.com/v1/audio/speech")
      expect(requests[0]?.headers.get("authorization")).toBe("Bearer sk-secret")
      expect(JSON.parse(requests[0]!.body)).toEqual({
        model: "gpt-4o-mini-tts",
        voice: "alloy",
        input: "One step at a time.\nThen Meno 82b again.",
        response_format: "mp3",
        speed: 1
      })
    }).pipe(Effect.provide(withVoice(OpenAiTtsNarrator.layer(), layer)))
  })

  it.effect("asks once when many ask at the same moment", () => {
    const { layer, requests } = fakeHttp(() => Effect.as(Effect.sleep("1 second"), soundReply(10)))
    return Effect.gen(function* () {
      const asking = yield* Effect.forkChild(
        Effect.all(
          Array.from({ length: 8 }, () => read()),
          { concurrency: "unbounded" }
        )
      )
      yield* TestClock.adjust("1 second")
      expect(yield* Fiber.join(asking)).toHaveLength(8)
      expect(requests).toHaveLength(1)
    }).pipe(Effect.provide(withVoice(OpenAiTtsNarrator.layer(), layer)))
  })

  it.effect("doesn't keep a failure", () => {
    const { layer, requests } = fakeHttp((_, tries) => (tries === 1 ? refused(400) : soundReply(10)))
    return Effect.gen(function* () {
      expect((yield* Effect.flip(read()))._tag).toBe("NarrationRejected")
      expect(isVoiced(yield* read())).toBe(true)
      expect(requests).toHaveLength(2)
    }).pipe(Effect.provide(withVoice(OpenAiTtsNarrator.layer(), layer)))
  })

  it.effect.each([
    [400, "NarrationRejected", 1],
    [422, "NarrationRejected", 1],
    [401, "NarrationUnavailable", 1],
    [402, "NarrationUnavailable", 1],
    [429, "NarrationRateLimited", 1],
    [503, "NarrationUnavailable", 2]
  ] as const)("says what a %s means", ([status, tag, tries]) => {
    const { layer, requests } = fakeHttp(() => refused(status, { "retry-after": "7" }))
    return Effect.gen(function* () {
      const asking = yield* Effect.forkChild(Effect.flip(read()))
      yield* TestClock.adjust("2 seconds")
      const error = yield* Fiber.join(asking)
      expect(error._tag).toBe(tag)
      expect(requests).toHaveLength(tries)
      // What's the caller's to change or will pass isn't a fault of ours.
      expect(ErrorReporter.isIgnored(error)).toBe(tag !== "NarrationUnavailable")
      if (error._tag === "NarrationRateLimited") expect(error.retryInSeconds).toBe(7)
    }).pipe(Effect.provide(withVoice(OpenAiTtsNarrator.layer(), layer)))
  })

  it.effect("tries again when the first try failed for a reason that passes", () => {
    const { layer, requests } = fakeHttp((_, tries) => (tries === 1 ? refused(500) : soundReply(10)))
    return Effect.gen(function* () {
      const asking = yield* Effect.forkChild(read())
      yield* TestClock.adjust("1 second")
      expect(isVoiced(yield* Fiber.join(asking))).toBe(true)
      expect(requests).toHaveLength(2)
    }).pipe(Effect.provide(withVoice(OpenAiTtsNarrator.layer(), layer)))
  })

  it.effect("stops waiting after twenty seconds", () => {
    const { layer } = fakeHttp(() => Effect.never)
    return Effect.gen(function* () {
      const asking = yield* Effect.forkChild(Effect.flip(read()))
      yield* TestClock.adjust("20 seconds")
      expect(yield* Fiber.join(asking)).toMatchObject({ _tag: "NarrationUnavailable", reason: "timedOut" })
    }).pipe(Effect.provide(withVoice(OpenAiTtsNarrator.layer(), layer)))
  })

  it.effect("doesn't pay for what can't be read, or keep what isn't a sound", () => {
    const { layer, requests } = fakeHttp(() => new Response("<html>", { headers: { "content-type": "text/html" } }))
    return Effect.gen(function* () {
      expect(yield* Effect.flip(read("alloy", ["a ".repeat(3000)]))).toMatchObject({ _tag: "NarrationRejected" })
      expect(yield* Effect.flip(read("alloy", [" "]))).toMatchObject({ _tag: "NarrationRejected" })
      expect(requests).toHaveLength(0)
      expect(yield* Effect.flip(read())).toMatchObject({ _tag: "NarrationUnavailable", reason: "badReply" })
    }).pipe(Effect.provide(withVoice(OpenAiTtsNarrator.layer(), layer)))
  })
})

describe("ElevenLabsNarrator", () => {
  const said = "One step at a time.\nThen Meno 82b again."
  const characters = said.split("")
  const starts = characters.map((_, i) => i * 0.1)
  const alignment = {
    characters,
    character_start_times_seconds: starts,
    character_end_times_seconds: starts.map((at) => at + 0.1)
  }

  it.effect("puts each word where the voice says it", () => {
    const { layer, requests } = fakeHttp(() => Response.json({ audio_base64: base64Mp3(160), alignment }))
    return Effect.gen(function* () {
      const track = yield* read("a/b")
      const at = (i: number) => track.wordTimings[i]
      expect(at(0)).toMatchObject({ word: "One", startMs: 0, endMs: 300 })
      expect(at(1)).toMatchObject({ word: "step", startMs: 400, endMs: 800 })
      expect(at(6)).toMatchObject({ word: "[[Meno", startMs: said.indexOf("Meno") * 100, captionIndex: 1 })
      expect(requests[0]?.url).toBe(
        "https://api.elevenlabs.io/v1/text-to-speech/a%2Fb/with-timestamps?output_format=mp3_44100_128"
      )
      expect(requests[0]?.headers.get("xi-api-key")).toBe("el-secret")
      expect(JSON.parse(requests[0]!.body)).toEqual({
        text: said,
        model_id: "eleven_multilingual_v2",
        voice_settings: { speed: 1 }
      })
    }).pipe(Effect.provide(withVoice(ElevenLabsNarrator.layer(), layer)))
  })

  it.effect("estimates when it sends no times, and asks for no speed it can't do", () => {
    const { layer, requests } = fakeHttp(() => Response.json({ audio_base64: base64Mp3(160), alignment: null }))
    return Effect.gen(function* () {
      const { synthesize } = yield* Narrator
      const track = yield* synthesize({ captions, voiceId: "v", pace: 2 })
      expect(track.wordTimings.at(-1)?.endMs).toBe(track.durationMs)
      expect(JSON.parse(requests[0]!.body)).toMatchObject({ voice_settings: { speed: 1.2 } })
    }).pipe(Effect.provide(withVoice(ElevenLabsNarrator.layer(), layer)))
  })

  it.effect("keeps its key out of whatever a failure prints", () => {
    const { layer } = fakeHttp(() => Response.json({ nothing: true }))
    return Effect.gen(function* () {
      const exit = yield* Effect.exit(read())
      expect(Exit.isFailure(exit)).toBe(true)
      const printed = Exit.isFailure(exit) ? Cause.pretty(exit.cause) + JSON.stringify(exit) : ""
      expect(printed).toContain("ElevenLabs")
      expect(printed).not.toContain("el-secret")
    }).pipe(Effect.provide(withVoice(ElevenLabsNarrator.layer(), layer)))
  })
})

describe("CloudflareAiTtsNarrator", () => {
  it.effect.each([
    ["the sound", () => soundReply(50)],
    ["JSON around it", () => Response.json({ result: { audio: base64Mp3(50) }, success: true })]
  ] as const)("takes %s", ([, answer]) => {
    const { layer, requests } = fakeHttp(answer)
    return Effect.gen(function* () {
      expect(yield* read("luna")).toMatchObject({ durationMs: 1306, audioBase64: base64Mp3(50) })
      expect(requests[0]?.url).toBe("https://api.cloudflare.com/client/v4/accounts/acc/ai/run/@cf/deepgram/aura-1")
      expect(requests[0]?.headers.get("authorization")).toBe("Bearer cf-secret")
      expect(JSON.parse(requests[0]!.body)).toMatchObject({ speaker: "luna", encoding: "mp3" })
    }).pipe(Effect.provide(withVoice(CloudflareAiTtsNarrator.layer(), layer)))
  })
})

describe("NarrationCache", () => {
  it.effect("lets go of what nobody has asked for in the longest time", () =>
    Effect.gen(function* () {
      const cache = yield* NarrationCache
      const track = (cacheKey: string): NarrationTrack => ({ cacheKey, durationMs: 1, wordTimings: [] })
      yield* Effect.forEach(["a", "b"], (key) => cache.set(key, track(key)))
      yield* cache.get("a")
      yield* cache.set("c", track("c"))
      const kept = yield* Effect.forEach(["a", "b", "c"], (key) => cache.get(key))
      expect(kept.map(Option.isSome)).toEqual([true, false, true])
    }).pipe(Effect.provide(NarrationCache.layerMemory({ capacity: 2 })))
  )
})

describe("narrate", () => {
  it.effect("moves the stage with the voice", () => {
    const { layer } = fakeHttp(() => soundReply(200))
    return Effect.gen(function* () {
      const { timeline, track } = yield* narrate({ captions, morph: [{ word: 6, step: 1 }] }, { voiceId: "alloy" })
      expect(timeline.durationMs).toBe(track?.durationMs)
      expect(timeline.cues.find(({ _tag }) => _tag === "Morph")?.atMs).toBe(track?.wordTimings[5]?.startMs)
    }).pipe(Effect.provide(withVoice(OpenAiTtsNarrator.layer(), layer)))
  })

  it.effect("goes on as text when there's no voice, and says why", () => {
    const { layer } = fakeHttp(() => refused(401))
    const heard: Array<string> = []
    return Effect.gen(function* () {
      const narrated = yield* narrateOrRead({ captions }, { voiceId: "alloy" }, ({ message }) =>
        Effect.sync(() => void heard.push(message))
      )
      expect(narrated.track).toBeUndefined()
      expect(narrated.timeline.words).toHaveLength(9)
      expect(heard).toEqual([
        "No voice: OpenAI turned the API key down. Fix: check the key and what it's allowed to do."
      ])
    }).pipe(Effect.provide(withVoice(OpenAiTtsNarrator.layer(), layer)))
  })
})

describe("the browser's player", () => {
  const track: NarrationTrack = { audioBase64: base64Mp3(10), durationMs: 261, wordTimings: [], cacheKey: "k" }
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
