import { describe, expect, it } from "@effect/vitest"
import { Effect, Fiber, Layer, Schema, Stream } from "effect"
import { TestClock } from "effect/testing"
import {
  alignAudioTimings,
  AudioPlayer,
  captionAt,
  estimateWordTimings,
  makeStageClock,
  metronomeTrack,
  morphExamples,
  morphScript,
  type NarrationTrack,
  PlaybackFailed,
  SilentAudioPlayer,
  type StageClockOptions,
  stageCuesBy,
  stageMachine,
  stageTimeline,
  StageTimeline,
  wordsIn
} from "../src/index.ts"

/** Six words, 600 ms apart, so a moment can be read off a test. */
const words = ["one", "two", "three.", "four", "five", "six."].map((word, wordIndex) => ({
  wordIndex,
  word,
  startMs: wordIndex * 600,
  endMs: wordIndex * 600 + 500,
  captionIndex: wordIndex < 3 ? 0 : 1
}))
const script = {
  captions: ["one two three.", "four five six."],
  stage: [
    { _tag: "Show", word: 2, part: "p1" },
    { _tag: "Mark", word: 5, part: "p2", signal: { link: "link1" } }
  ],
  morph: [
    { word: 0, step: 0 },
    { word: 4, step: 1 }
  ],
  diagram: [
    { word: 3, step: 1 },
    { word: 6, step: 2 }
  ]
} as const
const timeline = stageTimeline(script, { words })
const track: NarrationTrack = {
  audioBase64: "AAAA",
  durationMs: timeline.durationMs,
  wordTimings: words,
  cacheKey: "k"
}

describe("estimateWordTimings", () => {
  it("reads at the pace it's asked to, and rests where a reader does", () => {
    const plain = estimateWordTimings(["aaaaa bbbbb ccccc ddddd"], 200)
    expect(plain.map(({ startMs }) => startMs)).toEqual([0, 300, 600, 900])
    const stopped = estimateWordTimings(['He said "aaaa." Then, more'], 200)
    const gap = (i: number) => (stopped[i + 1]?.startMs ?? 0) - (stopped[i]?.endMs ?? 0)
    expect(gap(0)).toBe(0)
    // A full stop counts inside its quotation mark, and is a longer rest than a comma.
    expect(gap(2)).toBeGreaterThan(gap(3))
    expect(gap(3)).toBeGreaterThan(0)
  })

  it("comes out near the reading pace over a whole lesson", () => {
    const captions = morphExamples.typescript.steps.map(({ caption }) => caption)
    const timings = estimateWordTimings(captions, 250)
    const minutes = (timings.at(-1)?.endMs ?? 0) / 60_000
    expect(timings.length / minutes).toBeGreaterThan(180)
    expect(timings.length / minutes).toBeLessThan(260)
  })

  it("numbers words over every caption, and has none for silence", () => {
    const timings = estimateWordTimings(["a b", "", "  c  "])
    expect(timings.map(({ captionIndex, word, wordIndex }) => [wordIndex, word, captionIndex])).toEqual([
      [0, "a", 0],
      [1, "b", 0],
      [2, "c", 2]
    ])
    expect(estimateWordTimings([])).toEqual([])
    expect(estimateWordTimings(["a b"], 0)).toEqual(estimateWordTimings(["a b"]))
  })

  it.prop("never goes back, for any captions", [Schema.Array(Schema.String)], ([captions]) => {
    const timings = estimateWordTimings(captions)
    const moments = timings.flatMap(({ endMs, startMs }) => [startMs, endMs])
    expect(moments).toEqual(moments.toSorted((a, b) => a - b))
    expect(timings.length).toBe(captions.flatMap(wordsIn).length)
  })
})

describe("alignAudioTimings", () => {
  const spoken = (...said: ReadonlyArray<readonly [string, number, number]>) =>
    said.map(([word, startMs, endMs]) => ({ word, startMs, endMs }))

  it("takes each word's time from the voice, however the voice spells it", () => {
    const timings = alignAudioTimings(
      ["“Don't,” she said."],
      spoken(["dont", 100, 400], ["She", 450, 600], ["said", 620, 900])
    )
    expect(timings).toEqual([
      { wordIndex: 0, word: "“Don't,”", startMs: 100, endMs: 400, captionIndex: 0 },
      { wordIndex: 1, word: "she", startMs: 450, endMs: 600, captionIndex: 0 },
      { wordIndex: 2, word: "said.", startMs: 620, endMs: 900, captionIndex: 0 }
    ])
  })

  it("shares the time between two words it knows among those it doesn't", () => {
    const timings = alignAudioTimings(
      ["add 21 %% now"],
      spoken(["add", 0, 200], ["twenty", 200, 500], ["one", 500, 800], ["now", 1000, 1200])
    )
    expect(timings[1]?.startMs).toBe(200)
    expect(timings[2]?.startMs).toBeGreaterThan(200)
    expect(timings[2]?.endMs).toBe(1000)
    expect(timings[3]).toMatchObject({ startMs: 1000, endMs: 1200 })
  })

  it("keeps to the captions when the voice says nothing of its words, or says others", () => {
    expect(alignAudioTimings(["a b"], [])).toEqual(estimateWordTimings(["a b"]))
    const others = alignAudioTimings(["a b"], spoken(["x", 100, 500], ["y", 500, 1100]))
    expect(others[0]?.startMs).toBe(100)
    expect(others[1]?.endMs).toBe(1100)
  })

  const Spoken = Schema.Array(
    Schema.Struct({
      word: Schema.Literals(["a", "b", "c", "-"]),
      startMs: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 5000 })),
      endMs: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 5000 }))
    })
  )
  it.prop(
    "has every word in order, even from times that make no sense",
    [Schema.Array(Schema.Literals(["a b", "c", "b - a", "d"])), Spoken],
    ([captions, said]) => {
      const timings = alignAudioTimings(captions, said)
      expect(timings.map(({ word }) => word)).toEqual(captions.flatMap(wordsIn))
      const starts = timings.map(({ startMs }) => startMs)
      expect(starts).toEqual(starts.toSorted((a, b) => a - b))
      expect(timings.every(({ endMs, startMs }) => endMs >= startMs)).toBe(true)
    }
  )
})

describe("stageTimeline", () => {
  it("puts every kind of cue on one line, in order", () => {
    expect(timeline.cues.flatMap((cue) => (cue._tag === "Word" ? [] : [[cue._tag, cue.atMs]]))).toEqual([
      ["Morph", 0],
      ["Stage", 600],
      ["Diagram", 1200],
      ["Morph", 1800],
      ["Stage", 2400],
      ["Diagram", 3000]
    ])
    expect(Schema.is(StageTimeline)(timeline)).toBe(true)
  })

  it("starts each step of a morph with the first word of its caption", () => {
    const lesson = stageTimeline(morphScript(morphExamples.sql))
    const machine = stageMachine(lesson)
    lesson.cues.forEach((cue) => {
      if (cue._tag !== "Morph") return
      const state = machine.seek(cue.atMs)(machine.play(machine.start()))
      expect(state.currentMorphStep).toBe(cue.step)
      expect(captionAt(lesson, state)).toBe(cue.step)
    })
  })
})

describe("stageMachine", () => {
  const machine = stageMachine(timeline)
  const playing = machine.play(machine.start())

  it("has nothing out until it's played, and everything at the end", () => {
    const idle = machine.start()
    expect(idle).toMatchObject({ status: "idle", positionMs: 0, currentWordIndex: -1, currentMorphStep: 0 })
    expect(stageCuesBy(timeline, idle)).toEqual([])
    expect(playing).toMatchObject({ status: "playing", currentWordIndex: 0 })
    const ended = machine.tick(99_999)(playing)
    expect(ended).toMatchObject({ status: "ended", positionMs: 3500, currentWordIndex: 5, currentDiagramStep: 2 })
    expect(stageCuesBy(timeline, ended)).toHaveLength(2)
    expect(machine.play(ended)).toMatchObject({ status: "playing", positionMs: 0, currentWordIndex: 0 })
  })

  it("steps from caption to cue, and back", () => {
    const forward = [machine.start()]
    for (let i = 0; i < 6; i++) forward.push(machine.stepForward(forward.at(-1) ?? playing))
    expect(forward.map(({ positionMs }) => positionMs)).toEqual([0, 600, 1200, 1800, 2400, 3000, 3500])
    expect(forward.at(-1)?.status).toBe("ended")
    const back = machine.stepBackward(forward.at(-1) ?? playing)
    expect(back).toMatchObject({ status: "paused", positionMs: 3000 })
  })

  it("goes back past a cue that only just played, so a second press gets somewhere", () => {
    const just = machine.tick(1900)(playing)
    expect(machine.stepBackward(just).positionMs).toBe(1200)
    expect(machine.stepBackward(machine.pause(just)).positionMs).toBe(1800)
    expect(machine.stepBackward(machine.tick(2300)(playing)).positionMs).toBe(1800)
  })

  it("takes any number as a place to go", () => {
    expect(machine.seek(Number.NaN)(playing).positionMs).toBe(0)
    expect(machine.seek(-5)(playing).positionMs).toBe(0)
    expect(machine.seek(Infinity)(machine.start())).toMatchObject({ status: "ended", positionMs: 3500 })
    expect(machine.seekToWord(99)(playing).currentWordIndex).toBe(5)
    expect(machine.seekToWord(-1)(playing).currentWordIndex).toBe(0)
  })

  it("shows whole captions with less motion, and goes straight to the end with nothing to hear", () => {
    const start = machine.start({ reducedMotion: true })
    expect(start).toMatchObject({ status: "idle", currentWordIndex: 2, currentDiagramStep: 1, currentMorphStep: 0 })
    expect(machine.play(start)).toMatchObject({ status: "ended", positionMs: 3500, currentWordIndex: 5 })

    const voiced = stageMachine(timeline, { voiced: true })
    const heard = voiced.play(voiced.start({ reducedMotion: true }))
    expect(heard).toMatchObject({ status: "playing", currentWordIndex: 2 })
    expect(voiced.tick(1800)(heard)).toMatchObject({ currentWordIndex: 5, currentMorphStep: 1, currentDiagramStep: 2 })
    // With the voice off there's nothing left to wait for.
    expect(voiced.setMuted(true)(heard).status).toBe("ended")
  })

  it("has an end even with no words", () => {
    const empty = stageMachine(stageTimeline({ captions: [] }))
    expect(empty.play(empty.start())).toMatchObject({ status: "ended", positionMs: 0, currentWordIndex: -1 })
  })

  const Moves = Schema.Array(
    Schema.Union([
      Schema.Literals(["play", "pause", "stepForward", "stepBackward"]),
      Schema.Struct({ to: Schema.Literals(["seek", "tick", "seekToWord"]), n: Schema.Finite })
    ])
  )
  it.prop("shows what its place says, however it got there", [Moves, Schema.Boolean], ([moves, reducedMotion]) => {
    const state = moves.reduce(
      (now, move) => (typeof move === "string" ? machine[move](now) : machine[move.to](move.n)(now)),
      machine.start({ reducedMotion })
    )
    expect(state.positionMs).toBeGreaterThanOrEqual(0)
    expect(state.positionMs).toBeLessThanOrEqual(timeline.durationMs)
    expect(state.status === "ended").toBe(state.positionMs === timeline.durationMs)
    if (state.status === "idle") return
    const sought = machine.seek(state.positionMs)(machine.seek(1)(machine.start({ reducedMotion })))
    expect(sought).toMatchObject({
      currentWordIndex: state.currentWordIndex,
      currentMorphStep: state.currentMorphStep,
      currentDiagramStep: state.currentDiagramStep
    })
  })
})

const silent = (options: Partial<StageClockOptions> = {}) =>
  makeStageClock({ timeline, ...options }).pipe(Effect.provide(SilentAudioPlayer.layer))

describe("StageClock", () => {
  it.effect("says each word at its moment, and no sooner", () =>
    Effect.gen(function* () {
      const clock = yield* silent()
      yield* clock.play
      yield* TestClock.adjust(599)
      expect((yield* clock.state).currentWordIndex).toBe(0)
      yield* TestClock.adjust(1)
      expect((yield* clock.state).currentWordIndex).toBe(1)
      yield* TestClock.adjust(1200)
      expect(yield* clock.state).toMatchObject({ currentWordIndex: 3, currentMorphStep: 1, currentDiagramStep: 1 })
      yield* TestClock.adjust(1700)
      expect(yield* clock.state).toMatchObject({ status: "ended", positionMs: 3500, currentWordIndex: 5 })
      yield* TestClock.adjust("1 hour")
      expect((yield* clock.state).positionMs).toBe(3500)
    })
  )

  it.effect("sends every step of the stage once, in order", () =>
    Effect.gen(function* () {
      const clock = yield* silent()
      const steps = yield* clock.stateStream.pipe(
        Stream.map(({ currentDiagramStep, currentMorphStep, currentWordIndex }) => ({
          currentWordIndex,
          currentMorphStep,
          currentDiagramStep
        })),
        Stream.changes,
        Stream.take(7),
        Stream.runCollect,
        Effect.forkChild({ startImmediately: true })
      )
      yield* clock.play
      yield* TestClock.adjust(3500)
      const seen = yield* Fiber.join(steps)
      expect(seen.map(({ currentWordIndex }) => currentWordIndex)).toEqual([-1, 0, 1, 2, 3, 4, 5])
      expect(seen.map(({ currentMorphStep }) => currentMorphStep)).toEqual([0, 0, 0, 0, 1, 1, 1])
      expect(seen.map(({ currentDiagramStep }) => currentDiagramStep)).toEqual([0, 0, 0, 1, 1, 1, 2])
    })
  )

  it.effect.each([0.75, 1, 1.25, 1.5, 2] as const)("takes its length over its pace at %sx", (pace) =>
    Effect.gen(function* () {
      const clock = yield* silent({ pace })
      yield* clock.play
      yield* TestClock.adjust(Math.floor(3500 / pace) - 2)
      expect((yield* clock.state).status).toBe("playing")
      yield* TestClock.adjust(4)
      expect((yield* clock.state).status).toBe("ended")
    })
  )

  it.effect("keeps its place through a pause and a change of pace", () =>
    Effect.gen(function* () {
      const clock = yield* silent()
      yield* clock.play
      yield* TestClock.adjust(1010)
      yield* clock.pause
      expect(yield* clock.state).toMatchObject({ status: "paused", positionMs: 1010 })
      yield* TestClock.adjust("1 minute")
      expect((yield* clock.state).positionMs).toBe(1010)
      yield* clock.setPace(2)
      yield* clock.play
      yield* TestClock.adjust(500)
      yield* clock.setPace(1)
      expect((yield* clock.state).positionMs).toBe(2010)
      yield* TestClock.adjust(100)
      yield* clock.pause
      expect((yield* clock.state).positionMs).toBe(2110)
    })
  )

  it.effect("goes on from wherever it's sent", () =>
    Effect.gen(function* () {
      const clock = yield* silent()
      yield* clock.play
      yield* TestClock.adjust(100)
      yield* clock.seekToWord(4)
      expect(yield* clock.state).toMatchObject({ status: "playing", positionMs: 2400, currentWordIndex: 4 })
      yield* TestClock.adjust(600)
      expect((yield* clock.state).currentWordIndex).toBe(5)
      yield* clock.seek(0)
      yield* TestClock.adjust(50)
      expect(yield* clock.state).toMatchObject({ positionMs: 50, currentWordIndex: 0, currentMorphStep: 0 })
      yield* clock.stepForward
      yield* clock.stepForward
      expect(yield* clock.state).toMatchObject({ status: "playing", positionMs: 1200 })
      yield* clock.stepBackward
      expect((yield* clock.state).positionMs).toBe(600)
    })
  )

  it.effect("is at the end as soon as it's played, with less motion", () =>
    Effect.gen(function* () {
      const clock = yield* silent({ reducedMotion: true })
      yield* clock.play
      expect(yield* clock.state).toMatchObject({ status: "ended", currentWordIndex: 5, currentMorphStep: 1 })
    })
  )

  it.effect("stops with its scope", () =>
    Effect.gen(function* () {
      const clock = yield* Effect.scoped(Effect.tap(silent(), ({ play }) => play))
      yield* TestClock.adjust(2000)
      expect((yield* clock.state).positionMs).toBe(0)
    })
  )

  /** A voice whose place in the recording a test moves by hand. */
  const voice = (fails = false) => {
    const heard = { ms: 0, did: Array<string>() }
    const did = (what: string) => Effect.sync(() => void heard.did.push(what))
    const layer = Layer.succeed(AudioPlayer, {
      load: () => did("load"),
      play: fails ? Effect.fail(new PlaybackFailed({ why: "NotAllowedError" })) : did("play"),
      pause: did("pause"),
      seek: (ms) => Effect.andThen(did(`seek ${ms}`), () => Effect.sync(() => void (heard.ms = ms))),
      setPlaybackRate: (rate) => did(`rate ${rate}`),
      setMuted: (muted) => did(`muted ${muted}`),
      currentTimeMs: Effect.sync(() => heard.ms)
    })
    return { heard, layer }
  }

  it.effect("goes by the voice, so a voice that stalls holds the words back", () =>
    Effect.gen(function* () {
      const { heard, layer } = voice()
      const clock = yield* makeStageClock({ timeline, track }).pipe(Effect.provide(layer))
      yield* clock.play
      yield* TestClock.adjust("10 seconds")
      expect(yield* clock.state).toMatchObject({ status: "playing", currentWordIndex: 0 })
      heard.ms = 1850
      yield* TestClock.adjust(50)
      expect(yield* clock.state).toMatchObject({ positionMs: 1850, currentWordIndex: 3, currentMorphStep: 1 })
      yield* clock.setPace(1.5)
      yield* clock.setMuted(true)
      yield* clock.seek(600)
      expect(heard.did.slice(-3)).toEqual(["rate 1.5", "muted true", "seek 600"])
      heard.ms = 3500
      yield* TestClock.adjust(50)
      expect((yield* clock.state).status).toBe("ended")
      expect(heard.did.at(-1)).toBe("pause")
    })
  )

  it("can have a tick for a voice, at each word's own time", () => {
    const { audioBase64 = "", durationMs } = metronomeTrack(timeline, "k")
    const sound = Uint8Array.from(atob(audioBase64), (char) => char.charCodeAt(0)).subarray(44)
    expect(sound.length).toBe(durationMs * 8)
    const loud = (ms: number) => sound.subarray(ms * 8, ms * 8 + 160).some((sample) => Math.abs(sample - 128) > 20)
    expect(words.every(({ startMs }) => loud(startMs))).toBe(true)
    expect(words.some(({ startMs }) => loud(startMs + 300))).toBe(false)
  })

  it.effect("goes on in silence when the device won't play the voice", () =>
    Effect.gen(function* () {
      const clock = yield* makeStageClock({ timeline, track }).pipe(Effect.provide(voice(true).layer))
      yield* clock.play
      yield* TestClock.adjust(1800)
      expect(yield* clock.state).toMatchObject({ status: "playing", currentWordIndex: 3 })
    })
  )
})
