import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { AudioPlayer, morphExamples, type NarrationTrack, PlaybackFailed, stageTimeline } from "@tutor/media"
import { Effect, Layer } from "effect"
import { TestClock } from "effect/testing"
import { Component } from "effect/ui"
import { HtmlLocator, HtmlPlay, TestGlobalEvents, TestMediaQueries } from "effect/ui/html/testing"
import { Locator, Play, Story, TestHost } from "effect/ui/testing"
import {
  deckLayer,
  DriveDeck,
  morphTimeline,
  narratedWords,
  NarrationEvents as Events,
  NarrationMessage as Message,
  narrationShortcuts,
  placeWords,
  startNarration
} from "../src/media.logic.ts"
import * as native from "../src/media.native.ts"
import * as web from "../src/media.web.ts"

/** Six words, half a second each, in two captions. */
const captions = ["one two three.", "four five six."]
const wordTimings = ["one", "two", "three.", "four", "five", "six."].map((word, wordIndex) => ({
  wordIndex,
  word,
  startMs: wordIndex * 500,
  endMs: wordIndex * 500 + 500,
  captionIndex: wordIndex < 3 ? 0 : 1
}))
const script = { captions, morph: [{ word: 4, step: 1 }], diagram: [{ word: 6, step: 2 }] }
const timeline = stageTimeline(script, { words: wordTimings })
const track: NarrationTrack = { audioBase64: "AAAA", durationMs: 3000, wordTimings, cacheKey: "voice" }

const TestLive = Layer.mergeAll(
  TestHost.layer(),
  TestDevice.layer("ios"),
  TestMediaQueries.layer,
  TestGlobalEvents.layer
)
const named = (name: string) => HtmlLocator.role("button", { name })
const said = (state: string) => Locator.className("p-word").pipe(Locator.and(Locator.attr("data-state", state)))
/** Lets time go by, then lets what it set off be drawn. */
const wait = (ms: number) => Effect.andThen(TestClock.adjust(ms), TestHost.settle)

describe("NarrationBarLogic", () => {
  it.effect("drives the player with each thing it's asked, and tells the page what changed", () =>
    Effect.gen(function* () {
      const s = yield* Story.make(web.NarrationBarNoDeps, { timeline })
      const { clock } = s.model
      const driven = { seekMs: null, playing: true, pace: 1, muted: false } as const
      const playing = { ...clock, status: "playing", currentWordIndex: 0 } as const
      s.send(Message.ToggledPlay())
        .emitted(Events.Moved({ clock: playing }))
        .expectExact(DriveDeck.make(driven))
        .resolve(DriveDeck, Component.noop)
      // A tick inside a word is nobody's business, and the player needn't be told where it is.
      s.send(Message.Ticked({ ms: 200, turn: 0 })).expectNone()
      s.send(Message.Ticked({ ms: 1500, turn: 0 })).emitted(
        Events.Moved({ clock: { ...playing, positionMs: 1500, currentWordIndex: 3, currentMorphStep: 1 } })
      )
      s.send(Message.PickedWord({ wordIndex: 1 }))
        .emitted(Events.Moved({ clock: { ...playing, positionMs: 500, currentWordIndex: 1 } }))
        .expectExact(DriveDeck.make({ ...driven, seekMs: 500 }))
        .resolve(DriveDeck, Component.noop)
      // This place was read before the word was picked, so it's old.
      s.send(Message.Ticked({ ms: 1550, turn: 0 })).expectNone()
      expect(s.model.clock.positionMs).toBe(500)
    }).pipe(Effect.scoped)
  )

  it.effect("goes on from the same word when the voice comes while the text is playing", () =>
    Effect.gen(function* () {
      const s = yield* Story.make(web.NarrationBarNoDeps, { timeline })
      s.send(Message.ToggledPlay())
        .emitted(Events.Moved({ clock: { ...s.model.clock, status: "playing", currentWordIndex: 0 } }))
        .resolve(DriveDeck, Component.noop)
      s.send(Message.Ticked({ ms: 1100, turn: 0 }))
        .check(({ model }) => expect(model.clock.currentWordIndex).toBe(2))
        .emitted(Events.Moved({ clock: s.model.clock }))
      const slow = wordTimings.map((word) => ({ ...word, startMs: word.startMs * 2, endMs: word.endMs * 2 }))
      s.props({ timeline: stageTimeline(script, { words: slow }), track })
      s.send(Message.Loaded({ voiced: true }))
        .expectExact(DriveDeck.make({ seekMs: 2000, playing: true, pace: 1, muted: false }))
        .resolve(DriveDeck, Component.noop)
      expect(s.model.clock).toMatchObject({ positionMs: 2000, durationMs: 6000, currentWordIndex: 2 })
    }).pipe(Effect.scoped)
  )

  it("shows what its place says, through any few presses", () => {
    const explored = Story.explore(
      native.NarrationBarNoDeps,
      { timeline, track },
      {
        messages: ({ clock, turn }) => [
          Message.ToggledPlay(),
          Message.SteppedForward(),
          Message.SteppedBack(),
          Message.PickedPace({ pace: 1.5 }),
          Message.ToggledMute(),
          Message.ChangedMotion({ reduced: !clock.reducedMotion }),
          Message.Loaded({ voiced: true }),
          Message.Ticked({ ms: clock.positionMs + 700, turn })
        ],
        invariant: ({ model: { clock }, props }) => {
          const { durationMs, positionMs, status } = clock
          const words = narratedWords({ timeline: props.timeline, clock })
          return (
            positionMs >= 0 &&
            positionMs <= durationMs &&
            (status === "ended") === (positionMs === durationMs) &&
            // What's on the stage is always one whole caption.
            words.length === 3 &&
            words.every(({ state }) => state === "said" || status === "playing" || status === "paused")
          )
        },
        depth: 4,
        states: 20_000
      }
    )
    expect(explored.states).toBeGreaterThan(100)
  })

  it("says the time, and has a key for the voice only when there's one", () => {
    const { clock } = startNarration({ timeline })
    expect(placeWords({ ...clock, positionMs: 61_900, durationMs: 605_000 })).toBe("1:01 of 10:05")
    const keys = (voice?: NarrationTrack) => narrationShortcuts(voice).map(({ key }) => key)
    expect(keys()).toEqual(["k", "j", "l"])
    expect(keys(track)).toEqual(["k", "j", "l", "m"])
  })
})

describe("NarrationBar on the web", () => {
  it.effect("lets the words out at their own times, then offers to play again", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(web.NarrationBarComponent, { timeline })
      // Before it starts the words are all there to read.
      yield* play.expect(said("said")).toHaveCount(3)
      yield* play.click(named("Play"))
      yield* play.expect(said("current")).toHaveText("one")
      yield* play.expect(said("waiting")).toHaveCount(2)
      yield* wait(1050)
      yield* play.expect(said("current")).toHaveText("three.")
      yield* wait(500)
      yield* play.expect(said("current")).toHaveText("four")
      yield* wait(2000)
      yield* play.expect(named("Play again")).toExist()
      yield* play.expect(said("said")).toHaveCount(3)
      expect(play.root.text()).toContain("0:03 of 0:03")
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("goes faster, pauses, and goes to a word that's pressed", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(web.NarrationBarComponent, { timeline })
      yield* play.click(HtmlLocator.role("radio", { name: "2x" }))
      yield* play.click(named("Play"))
      yield* wait(550)
      yield* play.expect(said("current")).toHaveText("three.")
      yield* play.click(named("Pause"))
      yield* wait(5000)
      yield* play.expect(said("current")).toHaveText("three.")
      yield* play.click(Locator.text("one").pipe(Locator.and(Locator.className("p-word"))))
      yield* play.expect(said("current")).toHaveText("one")
      yield* play.click(named("On a step"))
      yield* play.expect(said("current")).toHaveText("four")
      yield* play.click(named("Back a step"))
      yield* play.expect(said("current")).toHaveText("one")
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("answers its keys", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(web.NarrationBarComponent, { timeline })
      yield* play.press("k")
      expect(play.root.model()?.clock.status).toBe("playing")
      yield* play.press("l")
      expect(play.root.model()?.clock.positionMs).toBe(1500)
      yield* play.press("k")
      yield* play.press("j")
      expect(play.root.model()?.clock).toMatchObject({ status: "paused", positionMs: 0 })
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("has every word at once with less motion, and no voice to wait for", () =>
    Effect.gen(function* () {
      yield* TestMediaQueries.set("(prefers-reduced-motion: reduce)", true)
      const play = yield* HtmlPlay.make(web.NarrationBarComponent, { timeline })
      yield* play.click(named("Play"))
      yield* play.expect(named("Play again")).toExist()
      yield* play.expect(said("waiting")).toBeAbsent()
      expect(play.root.model()?.clock).toMatchObject({ currentMorphStep: 1, currentDiagramStep: 2 })
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  /** A bar on a voice whose place a test moves by hand. */
  const withVoice = (fails = false) => {
    const heard = { ms: 0, did: Array<string>() }
    const did = (what: string) => Effect.sync(() => void heard.did.push(what))
    const player = Layer.succeed(AudioPlayer, {
      load: () => did("load"),
      play: fails ? Effect.fail(new PlaybackFailed({ why: "NotAllowedError" })) : did("play"),
      pause: did("pause"),
      seek: (ms) => Effect.sync(() => void (heard.ms = ms)),
      setPlaybackRate: (rate) => did(`rate ${rate}`),
      setMuted: (muted) => did(`muted ${muted}`),
      currentTimeMs: Effect.sync(() => heard.ms)
    })
    const Bar = Component.provide(web.NarrationBarNoDeps, deckLayer.pipe(Layer.provide(player)), { local: true })
    return { heard, Bar }
  }

  it.effect("keeps the words with the voice, and can turn it off", () =>
    Effect.gen(function* () {
      const { Bar, heard } = withVoice()
      const play = yield* HtmlPlay.make(Bar, { timeline, track })
      yield* play.click(named("Play"))
      expect(heard.did).toContain("load")
      expect(heard.did.at(-1)).toBe("play")
      // The recording is stuck, so the words wait for it.
      yield* wait(2000)
      yield* play.expect(said("current")).toHaveText("one")
      heard.ms = 2500
      yield* wait(50)
      yield* play.expect(said("current")).toHaveText("six.")
      yield* play.click(named("Voice"))
      expect(heard.did).toContain("muted true")
      yield* play.expect(named("Voice")).toHaveAttributes({ "aria-pressed": "false" })
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("goes on as text when the browser won't play the voice", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(withVoice(true).Bar, { timeline, track })
      yield* play.click(named("Play"))
      yield* wait(1050)
      yield* play.expect(said("current")).toHaveText("three.")
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("gives each bar a player of its own", () =>
    Effect.gen(function* () {
      const first = yield* HtmlPlay.make(web.NarrationBarComponent, { timeline })
      const second = yield* HtmlPlay.make(web.NarrationBarComponent, { timeline })
      yield* first.click(named("Play"))
      yield* wait(1050)
      expect(first.root.model()?.clock.currentWordIndex).toBe(2)
      expect(second.root.model()?.clock).toMatchObject({ status: "idle", positionMs: 0 })
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )
})

describe("NarratedMorph", () => {
  const spec = morphExamples.sql
  const starts = morphTimeline({ spec }).cues.flatMap((cue) => (cue._tag === "Morph" ? [cue.atMs] : []))
  const onStage = (index: number) =>
    HtmlLocator.role("button", { name: `Step ${index + 1} of 4: ${spec.steps[index]?.title}` })
  const isOn = { "aria-current": "step" }

  it.effect("changes the code with the first word about it, and goes where the code is stepped", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(web.NarratedMorphComponent, { spec })
      yield* play.click(named("Play"))
      yield* wait((starts[1] ?? 0) - 60)
      yield* play.expect(onStage(0)).toHaveAttributes(isOn)
      yield* wait(110)
      yield* play.expect(onStage(1)).toHaveAttributes(isOn)
      yield* play.click(onStage(3))
      yield* play.expect(onStage(3)).toHaveAttributes(isOn)
      yield* play.expect(said("current")).toHaveText("A")
      yield* play.click(onStage(0))
      // The same step again, from somewhere else, still sends the clock there.
      yield* wait((starts[1] ?? 0) + 50)
      yield* play.expect(onStage(1)).toHaveAttributes(isOn)
      yield* play.click(onStage(0))
      yield* play.expect(onStage(0)).toHaveAttributes(isOn)
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )
})

const called = (name: string) =>
  Locator.make(`view named ${JSON.stringify(name)}`, (root) =>
    Locator.elements(root).filter((node) => node.props?.["accessibilityLabel"] === name)
  )
const press = { x: 0, y: 0 }

describe("NarrationBar on iOS", () => {
  it.effect("plays the words in silence, at the same times", () =>
    Effect.gen(function* () {
      const play = yield* Play.make(native.NarrationBarComponent, { timeline, track })
      yield* play.fire(called("Play"), "press", press)
      yield* wait(1550)
      expect(play.root.model()?.clock).toMatchObject({ status: "playing", currentWordIndex: 3, currentMorphStep: 1 })
      // VoiceOver has the sentence whole, and doesn't wait for its words.
      yield* play.expect(called("four five six.")).toExist()
      yield* play.fire(called("Pause"), "press", press)
      yield* play.fire(called("Back a step"), "press", press)
      expect(play.root.model()?.clock).toMatchObject({ status: "paused", positionMs: 1500 })
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("moves the code with it", () =>
    Effect.gen(function* () {
      const play = yield* Play.make(native.NarratedMorphComponent, { spec: morphExamples.python })
      yield* play.fire(called("On a step"), "press", press)
      expect(play.root.text()).toContain("Step 2 of 4")
      yield* play.fire(called("Next step"), "press", press)
      expect(play.root.text()).toContain("Step 3 of 4")
      yield* play.expect(called(morphExamples.python.steps[2]?.caption ?? "")).toExist()
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )
})
