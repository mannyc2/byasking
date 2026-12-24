import { nothingYet, settled } from "../src/session/hosted.ts"
import { emptyStage } from "./support/stage.ts"
import * as Text from "@effect-diagram/text/Text"
import { describe, expect, it } from "@effect/vitest"
import { ShowBeat } from "@tutor/core/capabilities/stage"
import { CourseStage, StageStore } from "@tutor/core/ports/StageStore"
import { CourseView } from "@tutor/core/views"
import { encodeModel, resolveDiagramType } from "@tutor/diagram/engine"
import type { DiagramTypeName } from "@tutor/diagram/types"
import { CourseId, EventId, SessionHandle, SkillId } from "@tutor/domain"
import { DateTime, Deferred, Effect, Exit, Layer, PubSub, Queue, Schema, Scope, Stream } from "effect"
import { SecureRandom } from "effect/crypto"
import { TestClock } from "effect/testing"
import { Router } from "effect/ui"
import { HtmlLocator, HtmlPlay, HtmlScene } from "effect/ui/html/testing"
import { Menu, RadioGroup } from "effect/ui/kit"
import { Locator, TestHost } from "effect/ui/testing"
import { sessionLayer, SessionPageNoDeps } from "../src/pages/Session.ts"
import { AppRoute } from "../src/routes.ts"
import { ApiFailed } from "@tutor/core/client"
import { TurnLost } from "@tutor/client/hostedTurn"
import { HostedTurns, RunTurn } from "../src/session/agentStream.ts"
import type { TakeTurn } from "@tutor/core/capabilities/hosted"
import { AgentStreamEvent } from "@tutor/core/hosted/events"
import { SessionMessage } from "../src/session/definition.ts"
import { draw } from "../src/session/drawing.ts"
import { logic } from "./support/api.ts"
import { button, heading, link } from "./support/app.ts"
import { agentsAre, planWith, sessionScene, Standing } from "./support/standing.ts"
import { AnswerNotSent, SendAnswer, SessionFeed, type LiveCourse } from "@tutor/client/stage"
import { MemoryStage } from "../../../packages/core/test/memoryStage.ts"

const courseId = CourseId.make("logic")
const props = { courseId }
const course = Schema.decodeSync(Schema.toCodecJson(CourseView))(logic)
const eventOf = Schema.decodeUnknownSync(AgentStreamEvent)
const decodeStage = Schema.decodeUnknownSync(CourseStage)

const says = (text: string) => eventOf({ _tag: "TextDelta", text })
const calls = (name: string) => eventOf({ _tag: "ToolCall", id: name, name })
const returns = (name: string) => eventOf({ _tag: "ToolResult", id: name, name, ok: true })
const done = eventOf({ _tag: "Done", finishReason: "stop", inputTokens: 900, outputTokens: 80 })
const failed = (error: string, message: string) => eventOf({ _tag: "Failed", error, message })
const spent = (level: "warning" | "exhausted", percentUsed: number) =>
  eventOf({ _tag: "SpendNotice", level, percentUsed, resetsAt: "2027-01-01T00:00:00.000Z" })

const part = (id: string, text: string, over: Record<string, unknown> = {}) => ({ id, text, madeBy: "source", ...over })
const map = {
  _tag: "ArgumentMap",
  label: "Meno's argument",
  layout: "converging",
  premises: [
    part("p1", "You know it or you don't"),
    part("p2", "Either way you can't look", { madeBy: "tutor", why: "You said so on Tuesday." })
  ],
  conclusion: part("c", "Nobody can inquire")
}
/** The same map as the tutor draws it: only a course's own texts can be the source's words, so none of it is. */
const ours = {
  ...map,
  premises: map.premises.map((premise) => ({ ...premise, madeBy: "tutor" })),
  conclusion: { ...map.conclusion, madeBy: "tutor" }
}
const drew = (over: Record<string, unknown> = {}) =>
  eventOf({
    _tag: "BeatReady",
    beat: {
      id: "b1",
      says: ["Here it is drawn."],
      scene: ours,
      cues: [],
      ask: { _tag: "Stage", says: ["Which breaks?"] },
      ...over
    }
  })

/** A beat the server keeps, as the socket brings it. */
const stored = (seq: number, over: Record<string, unknown> = {}) => ({
  beatId: `beat-${seq}`,
  sessionId: "session-1",
  courseId: "logic",
  seq,
  revision: 1,
  skillId: "validity",
  title: `Step ${seq}`,
  scene: map,
  captions: [{ text: `Caption number ${seq}.` }],
  ask: { _tag: "Stage", says: { text: "Which premise breaks?" } },
  citations: [],
  marks: [],
  focus: null,
  createdAt: `2026-12-19T09:0${seq}:00.000Z`,
  ...over
})
const live = (beats: ReadonlyArray<unknown> = [], over: Record<string, unknown> = {}): LiveCourse => ({
  course,
  stage: decodeStage({
    ...emptyStage(courseId),
    ...(beats.length === 0 ? {} : { sessionId: "session-1" }),
    beats,
    ...over
  }),
  connected: true
})
/** What the tutor read into an answer, with the other way it can be read. */
const guess = {
  under: "p1",
  lead: "I read that as",
  value: "half",
  readings: [
    { value: "half", words: "you can half know it" },
    { value: "none", words: "you can't know it at all" }
  ]
}

const what = HtmlLocator.role("textbox", { name: "What to work on" })
const answer = HtmlLocator.role("textbox", { name: "Your answer" })
const item = (name: string) => HtmlLocator.role("menuitem", { name })
/** A step of the lesson, by its number. What it's called comes after. */
const step = (n: number) => HtmlLocator.role("button", { name: new RegExp(`^Step ${n} of`) })
/** Who teaches, picked in the lobby. */
const teacher = (name: string) => HtmlLocator.role("radio", { name })
const says$ = (text: string) => Locator.text(text, { exact: false })
const clock = DateTime.makeZonedUnsafe("2026-12-19T09:30:00Z", { timeZone: "Europe/Athens" })

const argsOf = ({ command }: { readonly command: unknown }) => (command as { readonly args: unknown }).args

/** The page on our own tutor's side, before the first turn. */
const here = (shown = live()) =>
  Effect.map(sessionScene(props), (s) => {
    s.loaded("live", shown)
    // Before a lesson it's a choice on the page. During one it's a menu on the bar.
    if (shown.stage.beats.length === 0) s.childEmit(RadioGroup, "teacher:choices", { _tag: "Picked", value: "here" })
    else s.childEmit(Menu, "teacher", { _tag: "Picked", value: "here" })
    return s.subscription("now", SessionMessage.Ticked({ now: clock }))
  })
/** The same, with the first turn asked for. */
const asked = (shown = live()) => Effect.map(here(shown), (s) => s.click(button("Start the lesson")))

describe("before a lesson, someone", () => {
  const lobby = (agents: ReturnType<typeof agentsAre>, plan: ReturnType<typeof planWith>) =>
    Effect.map(HtmlScene.make(SessionPageNoDeps, props), (s) =>
      s.loaded("live", live()).loaded("agents", agents).loaded("plan", plan)
    )
  const start = button("Start the lesson")

  it.effect("with no agent begins with our own tutor, whose first lesson is free", () =>
    Effect.gen(function* () {
      const s = yield* lobby(agentsAre(), planWith("free"))
      s.expect(teacher("Teach me here")).toHaveAttribute("aria-checked", "true")
      s.expect(says$("Your first lesson is free")).toExist().expect(start).toExist()
      // An agent of their own is still a way to learn, with something to do about it.
      s.childEmit(RadioGroup, "teacher:choices", { _tag: "Picked", value: "watch" })
      s.expect(says$("Connect it once")).toExist()
      s.expect(link("Connect an agent")).toHaveAttribute("href", "/?connect=agent")
      // Asking again who is connected doesn't undo the choice.
      s.loaded("agents", agentsAre()).expect(teacher("Connected agent")).toHaveAttribute("aria-checked", "true")
    })
  )

  it.effect("with an agent begins with that, and is told what to say to it", () =>
    Effect.gen(function* () {
      const s = yield* lobby(agentsAre("cursor"), planWith("free"))
      s.expect(teacher("Connected agent")).toHaveAttribute("aria-checked", "true")
      s.expect(says$("Ask Cursor")).toExist().expect(link("Connect an agent")).toBeAbsent()
    })
  )

  it.effect("nobody pays for is never offered a lesson that would be refused", () =>
    Effect.gen(function* () {
      const s = yield* lobby(agentsAre(), planWith(null))
      s.expect(says$("need the paid plan or your own model key")).toExist().expect(start).toBeAbsent()
      s.expect(link("Connect an agent")).toExist()
      s.expect(link("See plans")).toHaveAttribute("href", "/settings?tab=billing")
      s.expect(link("Use your own model key")).toHaveAttribute("href", "/settings?tab=connections")
      s.loaded("plan", planWith(null, { plan: "pro", status: "past_due" }))
      s.expect(says$("Your last payment didn't go through")).toExist().expect(link("Update your card")).toExist()
    })
  )

  it.effect("sees nothing to press until it's known who teaches and who pays", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SessionPageNoDeps, props)
      s.loaded("live", live()).loaded("agents", agentsAre())
      s.expect(says$("Loading your session.")).toExist().expect(start).toBeAbsent()
      s.loaded("plan", planWith("free")).expect(start).toExist()
    })
  )
})

describe("a lesson with our own tutor", () => {
  it.effect("starts from a press, or from what the learner wants to work on", () =>
    Effect.gen(function* () {
      const s = yield* here()
      s.expect(teacher("Teach me here")).toHaveAttribute("aria-checked", "true")
      s.expect(says$("nothing to install")).toExist()
      s.type(what, "  Why is Meno wrong?  ").keydown(what, "Enter")
      expect(s.pending.map(argsOf)).toEqual([{ courseId: "logic", sessionId: null, message: "Why is Meno wrong?" }])
      // What was asked holds the stage until there's a picture.
      s.expect(Locator.text("Why is Meno wrong?", { exact: false })).toExist()
      s.expect(says$("The hosted tutor is thinking")).toExist()
      s.next(RunTurn, done).end(RunTurn)

      const pressed = yield* asked(live([stored(1)]))
      expect(pressed.pending.map(argsOf)).toEqual([
        { courseId: "logic", sessionId: "session-1", message: "Teach me the next step of this course." }
      ])
      pressed.next(RunTurn, done).end(RunTurn)
    })
  )

  it.effect("says the tutor's words as they come, with what it's doing between them", () =>
    Effect.gen(function* () {
      const s = yield* asked()
      s.next(RunTurn, says("You say ")).expect(Locator.text("You say")).toExist()
      s.expect(says$("The hosted tutor is thinking")).toBeAbsent()
      s.next(RunTurn, says("that nobody can inquire.")).expect(says$("You say that nobody can inquire.")).toExist()
      s.next(RunTurn, calls("search_corpus")).expect(Locator.text("Reading the course's texts")).toExist()
      s.next(RunTurn, returns("search_corpus")).expect(Locator.text("Reading the course's texts")).toBeAbsent()
      // A sentence after a tool doesn't run into the one before it.
      s.next(RunTurn, says("Look again.")).expect(says$("inquire. Look again.")).toExist()
      // Nothing can be sent while the tutor talks.
      s.expect(button("Send")).toBeAbsent()
      s.next(RunTurn, done).end(RunTurn)
      s.expect(button("Stop")).toBeAbsent().expect(answer).toExist()
    })
  )

  it.effect("puts the beat it drew on the stage, and sends the answer as the next turn", () =>
    Effect.gen(function* () {
      const s = yield* asked()
      s.next(RunTurn, says("Two premises. ")).next(RunTurn, drew()).next(RunTurn, done).end(RunTurn)
      s.click(button("You know it or you don't")).type(answer, "You can half know").click(button("Send"))
      expect(s.pending.map(argsOf)).toEqual([
        { courseId: "logic", sessionId: null, message: "I point at “You know it or you don't”.\nYou can half know" }
      ])
      // The map stays up under the next turn's words.
      s.next(RunTurn, says("Half how?")).expect(says$("Half how?")).toExist()
      s.expect(Locator.text("Nobody can inquire")).toExist()
      s.next(RunTurn, done).end(RunTurn)
      // Both turns can be gone back to.
      s.click(step(1)).expect(says$("Viewing beat 1 of 2")).toExist().expect(answer).toBeAbsent()
      s.click(button("Return to now")).expect(answer).toExist()
    })
  )

  it.effect("says what a choice and how sure the learner is mean, in words", () =>
    Effect.gen(function* () {
      const choices = [
        { value: "a", label: "He was taught it" },
        { value: "b", label: "He recalled it" }
      ]
      const s = yield* asked()
      s.next(RunTurn, drew({ ask: { _tag: "Choice", says: ["How did he know?"], choices } }))
        .next(RunTurn, done)
        .end(RunTurn)
      s.click(button("He recalled it")).click(button("Send"))
      expect(s.pending.map(argsOf)).toMatchObject([{ message: "I pick “He recalled it”." }])
      s.next(RunTurn, done).end(RunTurn)
    })
  )

  const ofType = (type: DiagramTypeName, title: string) =>
    eventOf({
      _tag: "DiagramReady",
      diagramId: "dgm-1",
      revision: 1,
      diagram: {
        version: 3,
        type,
        title,
        model: encodeModel(type, resolveDiagramType(type).guide?.example),
        outline: [{ text: title, depth: 0 }]
      }
    })
  for (const type of ["sequence", "mindmap", "timeline"] as const) {
    it.effect(`draws a ${type} live, and a part of it that's pressed goes into the answer by name`, () =>
      Effect.gen(function* () {
        const s = yield* asked()
        s.next(RunTurn, ofType(type, "How it goes")).keepPending("board")
        s.expect(Locator.text("Loading How it goes")).toExist()
        const spec = s.queryInfo.find(({ name }) => name === "board")?.args as Parameters<typeof draw>[0]
        const board = yield* Effect.provideService(draw(spec), Text.TextMetrics, Text.metricsBuiltin)
        const pressed = board.parts[0]!
        s.loaded("board", board)
          .expect(HtmlLocator.role("img", { name: "How it goes" }))
          .toExist()
        // It's drawn again with nothing dimmed once there's a question, and the one that's up stays until then.
        s.next(RunTurn, done).keepPending("board").end(RunTurn)
        s.expect(HtmlLocator.role("img", { name: "How it goes" })).toExist()
        s.loaded("board", board).click(button(pressed.text)).click(button("Send"))
        expect(s.pending.map(argsOf)).toMatchObject([{ message: `I point at “${pressed.text}”.` }])
        s.next(RunTurn, done).end(RunTurn)
      })
    )
  }

  it.effect("joins a beat the tutor showed to its turn, whichever stream is first", () =>
    Effect.gen(function* () {
      const s = yield* asked()
      s.next(RunTurn, says("Let me show you."))
        .next(RunTurn, calls("show_beat"))
        .expect(Locator.text("Setting the stage"))
        .toExist()
      s.next(RunTurn, returns("show_beat")).loaded("live", live([stored(1)]))
      s.expect(heading("Step 1")).toExist().expect(says$("Let me show you.")).toExist()
      s.next(RunTurn, done).end(RunTurn)
      // The beat's own words follow the ones already said, and then its question.
      expect(s.subscriptions.some((name) => name.startsWith("words"))).toBe(true)
      s.fireDocument("keydown", { key: "ArrowRight" }).expect(says$("Which premise breaks?")).toExist()
      // The server keeps this beat, so the answer goes there first and then to the tutor.
      s.type(answer, "The first").click(button("Send"))
      expect(s.pending.map(argsOf)).toMatchObject([{ beatId: "beat-1", content: { text: "The first" } }])
      s.resolve(SendAnswer, undefined)
      expect(s.pending.map(argsOf)).toMatchObject([{ sessionId: "session-1", message: "The first" }])
      s.next(RunTurn, done).end(RunTurn)
    })
  )

  it.effect("goes on in words when the session a beat belongs to is over", () =>
    Effect.gen(function* () {
      const s = yield* asked()
      s.next(RunTurn, returns("show_beat"))
        .next(RunTurn, done)
        .end(RunTurn)
        .loaded("live", live([stored(1)]))
      s.fireDocument("keydown", { key: "ArrowRight" }).type(answer, "The first").click(button("Send"))
      s.fail(
        SendAnswer,
        new AnswerNotSent({ eventId: EventId.make("0196f1a4-0000-7000-8000-000000000001"), status: 409 })
      )
      expect(s.pending.map(argsOf)).toMatchObject([{ message: "The first" }])
      s.next(RunTurn, done).end(RunTurn)
    })
  )
})

const over = { _tag: "Done" } as const

describe("a turn that doesn't end well", () => {
  it.effect("stops when the learner says so, and can be sent again", () =>
    Effect.gen(function* () {
      const s = yield* asked()
      s.next(RunTurn, says("First of all")).click(button("Stop"))
      expect(s.interrupted.map(({ name }) => name)).toEqual(["tutor/web/RunTurn"])
      expect(s.pending).toEqual([])
      s.expect(Locator.text("You stopped the tutor.")).toExist().expect(says$("First of all")).toExist()
      s.click(button("Send it again"))
      expect(s.pending.map(argsOf)).toMatchObject([{ message: "Teach me the next step of this course." }])
      s.next(RunTurn, done).end(RunTurn)
    })
  )

  it.effect("is sent again after the connection drops, in place of the one that broke off", () =>
    Effect.gen(function* () {
      const s = yield* here()
      s.type(what, "Meno").keydown(what, "Enter").next(RunTurn, says("He"))
      s.fail(RunTurn, new TurnLost({ status: 0 }))
      s.expect(button("Try again")).toExist().click(button("Try again"))
      expect(s.pending.map(argsOf)).toMatchObject([{ message: "Meno" }])
      s.next(RunTurn, says("Once more.")).next(RunTurn, done).end(RunTurn)
      s.expect(says$("Once more.")).toExist().expect(step(1)).toBeAbsent()
    })
  )

  it.effect("says why the tutor failed in plain words, with the way to put it right", () =>
    Effect.gen(function* () {
      const s = yield* asked()
      s.next(RunTurn, failed("ByoKeyRejected", "Anthropic refused your key. Fix: check it in Settings.")).end(RunTurn)
      s.expect(says$("Anthropic refused your key. Check it in Settings.")).toExist()
      s.expect(link("Use your own model key")).toHaveAttribute("href", "/settings?tab=connections")
      s.expect(button("Send it again")).toExist()
    })
  )

  for (const status of [404, 501]) {
    it.effect(`falls back to the connected agent when the server has no tutor (${status}), words kept`, () =>
      Effect.gen(function* () {
        const s = yield* here()
        s.type(what, "Meno").keydown(what, "Enter").fail(RunTurn, new TurnLost({ status }))
        s.expect(says$("This server has no tutor of its own yet.")).toExist().expect(what).toHaveValue("Meno")
        s.click(button("Watch connected agent"))
          .expect(teacher("Connected agent"))
          .toHaveAttribute("aria-checked", "true")
        s.expect(Locator.text('Ask Claude Code: "Teach me the next step of Logic." The lesson shows here.')).toExist()
      })
    )
  }

  it.effect("asks a learner who was signed out to sign in, words kept", () =>
    Effect.gen(function* () {
      const s = yield* here()
      s.type(what, "Meno")
        .keydown(what, "Enter")
        .fail(RunTurn, new TurnLost({ status: 401 }))
      s.expect(says$("to be taught here. What you wrote is still in the box.")).toExist()
      s.expect(what).toHaveValue("Meno")
    })
  )

  it("isn't sent by itself when the page is come back to, and the last 20 turns are kept", () => {
    const turn = {
      said: "Meno",
      typed: "Meno",
      reviews: null,
      at: null,
      before: null,
      tool: null,
      picture: null,
      showed: false
    }
    const ran = Array.from({ length: 30 }, (_, at) => ({ ...turn, words: `Turn ${at}`, end: at === 29 ? null : over }))
    const kept = settled({ ...nothingYet, turns: ran, viewing: 3 })
    expect(kept.turns).toHaveLength(20)
    expect(kept.turns.at(-1)).toMatchObject({ words: "Turn 29", end: { _tag: "Lost" } })
    expect(kept.turns.at(-2)).toMatchObject({ end: over })
    expect(kept.viewing).toBeNull()
  })
})

describe("the month's budget", () => {
  it.effect("is told at 80%, with the way to use the learner's own key, and can be put away", () =>
    Effect.gen(function* () {
      const s = yield* asked()
      const line = says$("You've used 83% of this month's budget for the hosted tutor.")
      s.next(RunTurn, spent("warning", 83)).expect(line).toExist()
      s.expect(link("Use your own model key")).toHaveAttribute("href", "/settings?tab=connections")
      s.expect(link("See your plan")).toHaveAttribute("href", "/settings?tab=billing")
      s.expect(Locator.text("1 January 2027")).toExist()
      s.click(button("Close")).expect(line).toBeAbsent()
      // The same news again stays away. Running out altogether is other news.
      s.next(RunTurn, spent("warning", 91)).expect(link("Use your own model key")).toBeAbsent()
      s.next(RunTurn, spent("exhausted", 100))
        .expect(says$("This month's budget for the hosted tutor is used up."))
        .toExist()
      s.next(RunTurn, done).end(RunTurn)
    })
  )

  it.effect("says once that it's used up, though the turn fails for it too", () =>
    Effect.gen(function* () {
      const s = yield* asked()
      s.next(RunTurn, spent("exhausted", 100))
        .next(RunTurn, failed("BudgetExhausted", "You've used this month's budget. Fix: add a key."))
        .end(RunTurn)
      s.expect(says$("is used up.")).toExist().expect(says$("Add a key.")).toBeAbsent()
      s.expect(link("Use your own model key")).toHaveCount(1).expect(button("Send it again")).toExist()
      s.click(button("Close")).expect(says$("Add a key.")).toExist().expect(link("Use your own model key")).toExist()
    })
  )
})

const sessionId = SessionHandle.make("session-1")
const skillId = SkillId.make("validity")
const eventId = (last: number) => `0196f1a4-0000-7000-8000-00000000000${last}`

/** The page with its tutor's turns said one event at a time by the test, over a stage that really keeps its beats. */
const tutored = Effect.gen(function* () {
  const store = yield* StageStore
  const moves = yield* PubSub.unbounded<void>()
  const tell = <A, E>(write: Effect.Effect<A, E>) =>
    Effect.tap(write, () => PubSub.publish(moves, undefined)).pipe(
      Effect.mapError(() => new ApiFailed({ status: 409 }))
    )
  const feed = Layer.succeed(SessionFeed, {
    course: () => Effect.succeed(course),
    stage: (id) => store.courseStage({ courseId: id }),
    changes: () => Stream.concat(Stream.succeed(undefined), Stream.fromPubSub(moves)),
    answer: (answer) => tell(store.submitAnswer(answer)),
    steer: (steer) => tell(store.steerSession(steer)),
    removeOwnNode: (node) => tell(store.removeOwnNode(node))
  })
  const requests: Array<TakeTurn> = []
  const events = yield* Queue.unbounded<AgentStreamEvent>()
  const letGo = yield* Deferred.make<void>()
  const turns = Layer.succeed(HostedTurns, {
    turn: (request) => {
      requests.push(request)
      return Stream.fromQueue(events).pipe(
        Stream.takeUntil(({ _tag }) => _tag === "Done"),
        Stream.onExit((exit) => (Exit.hasInterrupts(exit) ? Deferred.succeed(letGo, undefined) : Effect.void))
      )
    }
  })
  const services = yield* Layer.build(
    sessionLayer.pipe(Layer.provide([feed, turns, SecureRandom.layerWebCrypto]), Layer.merge(Standing))
  )
  const page = yield* Scope.make()
  const play = yield* HtmlPlay.make(SessionPageNoDeps, props).pipe(Effect.provide(services), Scope.provide(page))
  yield* play.click(teacher("Teach me here"))
  return {
    play,
    store,
    requests,
    letGo,
    leave: Scope.close(page, Exit.void),
    shows: (beat: unknown) => tell(Effect.flatMap(Schema.decodeUnknownEffect(ShowBeat)(beat), store.showBeat)),
    /** The turn goes on with these, and the page has time to hear them. */
    hears: (...told: ReadonlyArray<AgentStreamEvent>) =>
      Effect.andThen(Queue.offerAll(events, told), TestClock.adjust("1 millis"))
  }
})
const onStage = Effect.provide(
  MemoryStage([{ sessionId, courseId, skills: [skillId] }]).pipe(
    Layer.merge(TestHost.layer()),
    Layer.merge(Router.memory({ routes: AppRoute })),
    Layer.merge(DateTime.layerCurrentZoneNamed("Europe/Athens"))
  )
)

describe("our tutor's reading of an answer", () => {
  const showing = (last: number, over: Record<string, unknown> = {}) => ({
    eventId: eventId(last),
    sessionId,
    skillId: "validity",
    title: `Step ${last}`,
    scene: map,
    captions: [{ text: "Look here." }],
    ask: { _tag: "Stage", says: { text: "Is that it?" } },
    ...over
  })
  /** A lesson up to a beat that reads something into the learner's last answer, with all its words out. */
  const guessed = Effect.gen(function* () {
    const lesson = yield* tutored
    const { hears, play, shows } = lesson
    yield* play.click(button("Start the lesson"))
    yield* shows(showing(1))
    yield* hears(returns("show_beat"), done)
    // The page has to have heard it before its words can run.
    yield* play.expect(heading("Step 1")).toExist()
    yield* TestClock.adjust("10 seconds")
    yield* play.click(button("You know it or you don't"))
    yield* play.type(answer, "You can half know it")
    yield* play.click(button("Send"))
    yield* shows(showing(2, { guess }))
    yield* hears(returns("show_beat"), done)
    yield* play.expect(heading("Step 2")).toExist()
    yield* TestClock.adjust("10 seconds")
    yield* play.expect(says$("I read that as")).toExist()
    return lesson
  })

  it.effect("is changed with a press, and the tutor hears which reading was meant", () =>
    Effect.gen(function* () {
      const { hears, play, requests, store } = yield* guessed
      yield* play.click(button("Change"))
      yield* play.click(button("You can't know it at all"))
      expect((yield* store.readAnswer({ sessionId })).answer).toMatchObject({
        pickedNodeId: "p1",
        pickedChoice: "none"
      })
      expect(requests).toHaveLength(3)
      expect(requests[2]?.message).toBe("I pick “you can't know it at all”.")
      yield* hears(says("Then not at all."), done)
      yield* play.expect(says$("Then not at all.")).toExist()
    }).pipe(onStage)
  )

  it.effect("gives its reason with the learner's own words, from its menu", () =>
    Effect.gen(function* () {
      const { play } = yield* guessed
      yield* play.click(button("Actions for I read that as you can half know it"))
      yield* play.click(item("Why the tutor thinks this"))
      yield* play.expect(Locator.text("“You can half know it”")).toExist()
    }).pipe(onStage)
  )
})

describe("the page as a turn runs", () => {
  it.effect("streams words onto the stage, and lets go of the turn when the learner leaves", () =>
    Effect.gen(function* () {
      const { hears, leave, letGo, play, requests } = yield* tutored
      yield* play.click(button("Start the lesson"))
      expect(requests).toEqual([
        { courseId: "logic", sessionId: "session-1", message: "Teach me the next step of this course." }
      ])
      yield* hears(says("What is "))
      yield* hears(says("virtue?"))
      yield* play.expect(says$("What is virtue?")).toExist()
      yield* leave
      yield* Deferred.await(letGo)
    }).pipe(onStage)
  )

  it.effect("keeps a turn going behind the agent's side", () =>
    Effect.gen(function* () {
      const { hears, play } = yield* tutored
      yield* play.click(button("Start the lesson"))
      yield* play.click(button("Who teaches: Our tutor"))
      yield* play.click(item("Watch connected agent"))
      yield* hears(says("While you were away."), done)
      yield* play.expect(says$("While you were away.")).toBeAbsent()
      yield* play.click(teacher("Teach me here"))
      yield* play.expect(says$("While you were away.")).toExist()
    }).pipe(onStage)
  )
})
