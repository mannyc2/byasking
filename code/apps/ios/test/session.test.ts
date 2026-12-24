import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { SessionHandle } from "@tutor/domain"
import { Effect, Ref } from "effect"
import { TestClock } from "effect/testing"
import { Locator } from "effect/ui/testing"
import { HapticLog } from "../src/services/haptics.ts"
import { Outbox } from "../src/services/outbox.ts"
import {
  choices,
  geometry,
  guess,
  moved,
  named,
  onPhone,
  openReview,
  openSession,
  saying,
  sessionId,
  shows,
  sse,
  stageStore,
  tutorApi
} from "./support/session.ts"
import { waitAfter } from "@tutor/client/stage"

const press = (name: string) => ({ locator: named(name), event: "press", payload: { x: 0, y: 0 } }) as const
const bar = named("Your answer")

type Setup = Effect.Success<typeof tutorApi>

/** The session screen over a fake API and a stage the test writes to, the socket already open. */
const lesson = <A, E, R>(
  test: (
    api: Setup & {
      readonly sockets: ReturnType<typeof onPhone>["sockets"]
      readonly play: Effect.Success<typeof openSession>
      /** Writes to the stage, then tells the socket so. */
      readonly tell: <B, F>(write: Effect.Effect<B, F>) => Effect.Effect<B, F>
    }
  ) => Effect.Effect<A, E, R>,
  setup: (api: Setup) => Effect.Effect<void> = () => Effect.void,
  opened = openSession
) =>
  Effect.gen(function* () {
    const api = yield* tutorApi
    yield* setup(api)
    const { layer, sockets } = onPhone(api.layer)
    return yield* Effect.gen(function* () {
      const play = yield* opened
      yield* TestClock.adjust("1 millis")
      const tell = <B, F>(write: Effect.Effect<B, F>) =>
        Effect.tap(write, () =>
          Effect.andThen(
            Effect.sync(() => sockets.at(-1)?.says(moved)),
            TestClock.adjust("1 millis")
          )
        )
      return yield* test({ ...api, sockets, play, tell })
    }).pipe(Effect.provide(layer))
  }).pipe(Effect.provide(stageStore))

/** Lets what's waiting on the simulated phone happen: messages, renders, the queries they start. */
const settle = (play: { readonly expect: Effect.Success<typeof openSession>["expect"] }) =>
  play.expect(named("Close")).toExist()

/** Lets the words of a short beat out at the reading pace, a second at a time. */
const said = (play: Parameters<typeof settle>[0]) =>
  Effect.forEach(Array.from({ length: 5 }), () => Effect.andThen(TestClock.adjust("1 second"), settle(play)), {
    discard: true
  })

describe("a lesson on the phone", () => {
  it.effect("shows the tutor's beat as the socket says it came, a word at a time", () =>
    lesson(({ play, tell, store }) =>
      Effect.gen(function* () {
        yield* play.expect(saying("Cursor is teaching this course")).toExist()
        yield* tell(store.showBeat(shows(1, "The square")))
        yield* play.expect(Locator.text("The square")).toExist()
        yield* play.expect(saying("What breaks?")).toBeAbsent()
        yield* said(play)
        yield* play.expect(saying("What breaks?")).toExist()
        yield* play.expect(Locator.text("Live")).toExist()
      })
    )
  )

  it.effect("takes an answer on the stage with how sure the learner is, then moves on and looks back", () =>
    lesson(({ play, store, tell }) =>
      Effect.gen(function* () {
        yield* tell(store.showBeat(shows(1, "The square")))
        yield* said(play)
        const part = press("Twice the side")
        yield* play.fire(part.locator, part.event, part.payload)
        yield* play.fire(bar, "input", { value: "The area grows faster" })
        // Low, Medium, High: the third segment.
        yield* play.fire(named("How sure are you?"), "change", { index: 2 })
        yield* play.fire(named("Send"), "press", { x: 0, y: 0 })
        yield* play.expect(saying("Cursor is thinking")).toExist()
        expect((yield* store.readAnswer({ sessionId })).answer).toMatchObject({
          pickedNodeId: "p1",
          text: "The area grows faster",
          confidence: "high"
        })
        expect(yield* Effect.flatMap(HapticLog, Ref.get)).toContain("success")

        yield* tell(store.showBeat(shows(2, "The diagonal")))
        yield* play.expect(Locator.text("The diagonal")).toExist()
        yield* play.expect(saying("Cursor is thinking")).toBeAbsent()
        yield* play.fire(named("Step 1 of 2"), "press", { x: 0, y: 0 })
        yield* play.expect(Locator.text("The square")).toExist()
        yield* play.fire(named("Return to now"), "press", { x: 0, y: 0 })
        yield* play.expect(Locator.text("The diagonal")).toExist()
      })
    )
  )

  it.effect("takes a choice as the answer, with no answer bar beside it", () =>
    lesson(({ play, store, tell }) =>
      Effect.gen(function* () {
        yield* tell(store.showBeat(shows(1, "How he knew", { ask: choices })))
        yield* said(play)
        yield* play.expect(bar).toBeAbsent()
        yield* play.fire(named("He recalled it"), "press", { x: 0, y: 0 })
        yield* play.fire(named("Send"), "press", { x: 0, y: 0 })
        expect((yield* store.readAnswer({ sessionId })).answer).toMatchObject({ pickedChoice: "recalled" })
      })
    )
  )

  it.effect("sends the learner's correction of the tutor's stated guess", () =>
    lesson(({ play, store, tell }) =>
      Effect.gen(function* () {
        yield* tell(store.showBeat(shows(1, "The square", { guess })))
        yield* said(play)
        yield* play.expect(saying("I read your answer as")).toExist()
        yield* play.fire(named("Change"), "press", { x: 0, y: 0 })
        yield* play.fire(named("A guess"), "press", { x: 0, y: 0 })
        expect((yield* store.readAnswer({ sessionId })).answer).toMatchObject({
          pickedNodeId: "p1",
          pickedChoice: "guessing"
        })
      })
    )
  )

  it.effect("steers the tutor from its menu", () =>
    lesson(({ play, store, tell }) =>
      Effect.gen(function* () {
        yield* tell(store.showBeat(shows(1, "The square")))
        yield* said(play)
        yield* play.fire(named("Steer the tutor"), "press", { x: 0, y: 0 })
        yield* play.fire(named("Just tell me"), "press", { x: 0, y: 0 })
        // The stage moved, and the socket says so.
        yield* tell(Effect.void)
        yield* play.expect(Locator.text("You asked to just be told.")).toExist()
        expect((yield* store.readAnswer({ sessionId })).steer?.signal).toBe("just_tell_me")
      })
    )
  )
})

describe("the live socket on the phone", () => {
  it("waits twice as long after each failure, up to 30 seconds", () => {
    expect([0, 1, 2, 5, 9].map((n) => waitAfter(n))).toMatchObject(
      [1, 2, 4, 30, 30].map((seconds) => ({ value: { _tag: "Millis", millis: seconds * 1000 } }))
    )
  })

  it.effect("says it's offline when the socket drops, and connects again after a second", () =>
    lesson(({ play, sockets, store, tell }) =>
      Effect.gen(function* () {
        yield* tell(store.showBeat(shows(1, "The square")))
        yield* said(play)
        sockets[0]?.drops()
        yield* TestClock.adjust("1 millis")
        yield* play.expect(saying("You're offline")).toExist()
        yield* TestClock.adjust("1 second")
        expect(sockets.length).toBe(2)
        yield* play.expect(saying("You're offline")).toBeAbsent()
        yield* play.expect(Locator.text("Live")).toExist()
      })
    )
  )

  it.effect("closes behind another app, and opens again in front with what was missed", () =>
    lesson(({ play, sockets, store }) =>
      Effect.gen(function* () {
        const device = yield* TestDevice.TestDevice
        device.setAppState("background")
        yield* TestClock.adjust("1 millis")
        yield* play.expect(Locator.text("Geometry")).toExist()
        expect(sockets[0]?.readyState).toBe(3)
        yield* store.showBeat(shows(1, "The square"))
        device.setAppState("active")
        yield* TestClock.adjust("1 millis")
        yield* play.expect(Locator.text("The square")).toExist()
        expect(sockets.length).toBe(2)
        yield* play.expect(Locator.text("The square")).toExist()
      })
    )
  )

  it.effect("holds an answer made with no network, says so, and sends it once the network is back", () =>
    lesson(({ play, state, store, tell }) =>
      Effect.gen(function* () {
        yield* tell(store.showBeat(shows(1, "The square")))
        yield* said(play)
        state.offline = true
        yield* play.fire(bar, "input", { value: "It doubles twice" })
        yield* play.fire(named("Send"), "press", { x: 0, y: 0 })
        yield* play.expect(saying("Your answer will send when you're back")).toExist()
        const outbox = yield* Outbox
        expect(yield* outbox.waiting).toMatchObject([{ sessionId, text: "It doubles twice" }])
        state.offline = false
        expect(yield* outbox.flush).toEqual({ sent: 1, refused: 0, waiting: 0 })
        expect((yield* store.readAnswer({ sessionId })).answer).toMatchObject({ text: "It doubles twice" })
      })
    )
  )
})

describe("the hosted tutor on the phone", () => {
  it.effect("asks it about the course, and shows its reply as it streams", () =>
    lesson(
      ({ play, state }) =>
        Effect.gen(function* () {
          yield* play.expect(saying("Ask the tutor anything")).toExist()
          yield* play.fire(named("Ask the tutor"), "input", { value: "What is area?" })
          yield* play.fire(named("Send"), "press", { x: 0, y: 0 })
          yield* TestClock.adjust("1 millis")
          yield* play.expect(Locator.text("Good question.")).toExist()
          // Geometry's session is open, so the turn belongs to it.
          expect(JSON.parse(state.turns[0] ?? "{}")).toEqual({
            courseId: "geometry",
            sessionId: "session-1",
            message: "What is area?"
          })
        }),
      ({ state }) =>
        Effect.sync(() => {
          state.course = geometry(null)
        })
    )
  )

  it.effect.each([null, "hosted", "web"])("is there to ask when %s teaches the course", (agent) =>
    lesson(
      ({ play }) => play.expect(named("Ask the tutor")).toExist(),
      ({ state }) =>
        Effect.sync(() => {
          state.course = geometry(agent)
        })
    )
  )

  it.effect("says in words what the tutor is doing, and starts a new sentence after it", () => {
    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>()
    const reply = writable.getWriter()
    const tells = (...events: Parameters<typeof sse>[0]) =>
      Effect.andThen(
        Effect.promise(() => reply.write(new TextEncoder().encode(sse(events)))),
        TestClock.adjust("1 millis")
      )
    return lesson(
      ({ play }) =>
        Effect.gen(function* () {
          yield* play.fire(named("Ask the tutor"), "input", { value: "What is area?" })
          yield* play.fire(named("Send"), "press", { x: 0, y: 0 })
          yield* tells({ _tag: "TextDelta", text: "Let me look." }, { _tag: "ToolCall", id: "1", name: "find_beats" })
          yield* play.expect(Locator.text("Looking for a step that fits")).toExist()
          yield* tells(
            { _tag: "ToolResult", id: "1", name: "find_beats", ok: true },
            { _tag: "ToolCall", id: "2", name: "get_learner_state" }
          )
          // Most tools go by without a word, and none is ever named.
          yield* play.expect(Locator.text("Looking for a step that fits")).toBeAbsent()
          yield* play.expect(saying("get_learner_state")).toBeAbsent()
          yield* tells({ _tag: "TextDelta", text: "Start with a square." })
          yield* play.expect(Locator.text("Let me look. Start with a square.")).toExist()
        }),
      ({ state }) =>
        Effect.sync(() => {
          state.course = geometry(null)
          state.turn = readable
        })
    )
  })

  it.effect("begins with the review the learner came for, once", () =>
    lesson(
      ({ play, state, tell }) =>
        Effect.gen(function* () {
          yield* play.expect(Locator.text("Good question.")).toExist()
          yield* tell(Effect.void)
          yield* settle(play)
          expect(state.turns.map((turn) => JSON.parse(turn).message)).toEqual(['Review "Area" with me. It\'s due.'])
        }),
      ({ state }) =>
        Effect.sync(() => {
          state.course = geometry(null, 3, "1969-12-31T00:00:00Z")
        }),
      openReview
    )
  )

  it.effect("asks for no review while the learner's own agent is teaching", () =>
    lesson(
      ({ play, state }) =>
        Effect.gen(function* () {
          yield* settle(play)
          expect(state.turns).toEqual([])
        }),
      ({ state }) =>
        Effect.sync(() => {
          state.course = geometry("cursor", 3, "1969-12-31T00:00:00Z")
        }),
      openReview
    )
  )

  it.effect("draws a diagram beat as parts to press, sends the one picked, and opens its outline in words", () => {
    const diagram = {
      _tag: "Diagram",
      label: "How a check moves a level",
      nodes: [
        { id: "check", text: "A check", madeBy: "source" },
        { id: "level", text: "The level", madeBy: "source" }
      ],
      edges: [{ from: "check", to: "level", words: "raises" }],
      outline: [
        { text: "A check", depth: 0 },
        { text: "raises the level", depth: 1 }
      ],
      signals: {}
    }
    return lesson(({ play, store, tell }) =>
      Effect.gen(function* () {
        const stateOf = (name: string) => {
          const node = play.root.get(named(name))
          return node._tag === "Text" ? undefined : node.props["accessibilityState"]
        }
        yield* tell(store.showBeat(shows(1, "Check and level", { scene: diagram })))
        yield* said(play)
        yield* play.expect(named("How a check moves a level")).toExist()
        // The outline is shut until asked for, and says it is.
        yield* play.expect(Locator.text("raises the level")).toBeAbsent()
        expect(stateOf("In words")).toEqual({ expanded: false })
        yield* play.fire(named("In words"), "press", { x: 0, y: 0 })
        yield* play.expect(Locator.text("raises the level")).toExist()
        expect(stateOf("In words")).toEqual({ expanded: true })

        yield* play.fire(named("The level"), "press", { x: 0, y: 0 })
        expect(stateOf("The level")).toEqual({ selected: true })
        yield* play.fire(named("A check"), "press", { x: 0, y: 0 })
        expect(stateOf("A check")).toEqual({ selected: true })
        expect(stateOf("The level")).toEqual({ selected: false })
        yield* play.fire(bar, "input", { value: "The check does" })
        yield* play.fire(named("Send"), "press", { x: 0, y: 0 })
        yield* play.expect(saying("Cursor is thinking")).toExist()
        expect((yield* store.readAnswer({ sessionId })).answer).toMatchObject({
          pickedNodeId: "check",
          text: "The check does"
        })
      })
    )
  })

  it.effect("gives the words back when a turn fails", () =>
    lesson(
      ({ play }) =>
        Effect.gen(function* () {
          yield* play.fire(named("Ask the tutor"), "input", { value: "What is area?" })
          yield* play.fire(named("Send"), "press", { x: 0, y: 0 })
          yield* TestClock.adjust("1 millis")
          yield* play.expect(saying("The tutor's model didn't answer.")).toExist()
          expect(play.root.model()?.draft.text).toBe("What is area?")
        }),
      ({ state }) =>
        Effect.sync(() => {
          state.course = geometry(null)
          state.turn = sse([{ _tag: "Failed", error: "ModelFailed", message: "The tutor's model didn't answer." }])
        })
    )
  )

  it.effect("takes an answer on a hosted beat as a turn, with what was pressed", () =>
    lesson(
      ({ play, state, store, tell }) =>
        Effect.gen(function* () {
          yield* tell(store.showBeat(shows(1, "The square")))
          yield* said(play)
          yield* play.fire(named("Twice the side"), "press", { x: 0, y: 0 })
          yield* play.fire(bar, "input", { value: "It grows" })
          yield* play.fire(named("Send"), "press", { x: 0, y: 0 })
          yield* TestClock.adjust("1 millis")
          expect(JSON.parse(state.turns[0] ?? "{}")).toEqual({
            courseId: "geometry",
            sessionId: "session-1",
            message: "It grows (about Twice the side)"
          })
          yield* play.expect(Locator.text("Good question.")).toExist()
        }),
      ({ state }) =>
        Effect.sync(() => {
          state.course = geometry("hosted")
        })
    )
  )
})

describe("the end of a session on the phone", () => {
  it.effect("says what it came to once the session closes, and how the levels moved", () =>
    lesson(({ play, state, store, tell }) =>
      Effect.gen(function* () {
        yield* tell(store.showBeat(shows(1, "The square")))
        yield* play.expect(Locator.text("The square")).toExist()
        // The server shows no beats once it closes: the summary is from what the screen saw.
        state.closed = true
        state.course = geometry("cursor", 4)
        yield* tell(Effect.void)
        yield* TestClock.adjust("1 minute")
        yield* play.expect(Locator.text("You worked on Area.")).toExist()
        yield* play.expect(Locator.text("Levels that changed")).toExist()
        yield* play.expect(named("Done")).toExist()
      })
    )
  )

  it.effect("compares a second session with the levels as it began, and not as the first one did", () =>
    lesson(({ play, state, store, tell }) =>
      Effect.gen(function* () {
        yield* tell(store.showBeat(shows(1, "The square")))
        yield* play.expect(Locator.text("The square")).toExist()
        state.closed = true
        state.course = geometry("cursor", 4)
        yield* tell(Effect.void)
        yield* TestClock.adjust("1 minute")
        yield* play.expect(Locator.text("Levels that changed")).toExist()

        state.closed = false
        state.session = SessionHandle.make("session-2")
        yield* tell(Effect.void)
        yield* play.expect(Locator.text("The square")).toExist()
        state.closed = true
        yield* tell(Effect.void)
        yield* play.expect(Locator.text("You worked on Area.")).toExist()
        yield* play.expect(Locator.text("Levels that changed")).toBeAbsent()
      })
    )
  )

  it.effect("says the session ended with nothing to sum up when it closed before any beat", () =>
    lesson(({ play, state, tell }) =>
      Effect.gen(function* () {
        state.closed = true
        yield* tell(Effect.void)
        yield* TestClock.adjust("1 minute")
        yield* play.expect(Locator.text("The session ended before anything was shown.")).toExist()
      })
    )
  )
})
