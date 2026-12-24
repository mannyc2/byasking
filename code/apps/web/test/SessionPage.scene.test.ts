import { describe, expect, it } from "@effect/vitest"
import { Effect, Predicate, Schema } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import * as Text from "@effect-diagram/text/Text"
import { CourseStage } from "@tutor/core/ports/StageStore"
import { CourseView } from "@tutor/core/views"
import { CourseId, EventId, Level } from "@tutor/domain"
import { SessionPageNoDeps } from "../src/pages/Session.ts"
import { ApiFailed } from "@tutor/core/client"
import { BoardUndrawn } from "../src/session/Board.ts"
import { SessionMessage } from "../src/session/definition.ts"
import { draw } from "../src/session/drawing.ts"
import { emptyStage } from "./support/stage.ts"
import { logic } from "./support/api.ts"
import { AnswerNotSent, SendAnswer, type LiveCourse } from "@tutor/client/stage"

const props = { courseId: CourseId.make("logic") }
const course = Schema.decodeSync(Schema.toCodecJson(CourseView))(logic)
const stage = emptyStage(props.courseId)

const part = (id: string, text: string, over: Record<string, unknown> = {}) => ({ id, text, madeBy: "source", ...over })
const map = {
  _tag: "ArgumentMap",
  label: "Meno's argument",
  layout: "converging",
  premises: [
    part("p1", "You know it or you don't"),
    part("p2", "Either way you can't look for it", { madeBy: "tutor", why: "You said so on Tuesday." })
  ],
  conclusion: part("c", "Nobody can inquire")
}
const ask = { _tag: "Stage", says: { text: "Which premise breaks?" } }
const beat = (seq: number, over: Record<string, unknown> = {}) => ({
  beatId: `beat-${seq}`,
  sessionId: "session-1",
  courseId: "logic",
  seq,
  revision: 1,
  skillId: "validity",
  title: `Step ${seq}`,
  scene: map,
  captions: [{ text: `Caption number ${seq}.` }],
  ask,
  citations: [],
  marks: [],
  focus: null,
  createdAt: `2026-12-19T09:0${seq}:00.000Z`,
  ...over
})
const decodeStage = Schema.decodeUnknownSync(CourseStage)
const lesson = (beats: ReadonlyArray<unknown>, over: Record<string, unknown> = {}) =>
  decodeStage({ ...emptyStage(props.courseId), sessionId: "session-1", beats, ...over })
const teaching = { ...course, activeAgent: "claude_code" as const }
const seen = (shown: CourseStage, over: Partial<LiveCourse> = {}): LiveCourse => ({
  course: teaching,
  stage: shown,
  connected: true,
  ...over
})

describe("SessionPage", () => {
  it.effect("shows who is teaching and each skill's level while the session goes on", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SessionPageNoDeps, props)
      s.loaded("live", { course: { ...course, activeAgent: "claude_code" }, stage, connected: true })
        .expect(HtmlLocator.role("heading", { name: "Logic" }))
        .toExist()
        .expect(Locator.text("Claude Code is teaching this course."))
        .toExist()
        .expect(Locator.text("Live"))
        .toExist()
        .expect(HtmlLocator.role("img", { name: /level 2 of 5/ }))
        .toExist()
        .expect(Locator.text("Takes truth for validity"))
        .toExist()
    })
  )

  it.effect("drops the live dot when no agent is teaching", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SessionPageNoDeps, props)
      s.loaded("live", { course, stage, connected: true })
        .expect(Locator.text("No session right now. Ask your agent to teach this course, and it shows here."))
        .toExist()
        .expect(Locator.text("Live"))
        .toBeAbsent()
    })
  )

  it.effect("shows the course and who is teaching while the socket connects", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SessionPageNoDeps, props)
      s.loaded("live", { course: { ...course, activeAgent: "cursor" }, stage, connected: false })
        .expect(Locator.text("Connecting"))
        .toExist()
        .expect(HtmlLocator.role("img", { name: /level 2 of 5/ }))
        .toExist()
        .expect(Locator.text("Cursor is teaching this course."))
        .toExist()
    })
  )

  it.effect("says it's connecting again after a drop, even with nobody teaching", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SessionPageNoDeps, props)
      s.loaded("live", { course, stage, connected: true })
        .expect(Locator.text("Connecting"))
        .toBeAbsent()
        .loaded("live", { course, stage, connected: false })
        .expect(Locator.text("Connecting"))
        .toExist()
        .expect(HtmlLocator.role("img", { name: /level 2 of 5/ }))
        .toExist()
    })
  )

  it.effect("explains why it can't show the session", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SessionPageNoDeps, props)
      s.loadFailed("live", new ApiFailed({ status: 0 }))
        .expect(HtmlLocator.role("heading", { name: "Couldn't load this session" }))
        .toExist()
    })
  )
})

const button = (name: string) => HtmlLocator.role("button", { name })
const bar = HtmlLocator.role("textbox", { name: "Your answer" })
const eventId = EventId.make("0196f1a4-0000-7000-8000-000000000001")
const key = (name: string) => ({ key: name })

/** What each call still on its way was sent with. */
const sentBy = ({ pending }: { readonly pending: ReadonlyArray<{ readonly command: unknown }> }) =>
  pending.map(({ command }) => (Predicate.hasProperty(command, "args") ? command.args : undefined))

/** The page with this on its stage, and the words of the last beat already out. */
const opened = (live: LiveCourse) =>
  Effect.map(HtmlScene.make(SessionPageNoDeps, props), (s) =>
    s.loaded("live", live).fireDocument("keydown", key("ArrowRight"))
  )

describe("a lesson on the page", () => {
  it.effect("lets a beat's words out one at a time, pauses on the space bar, and asks once they're all out", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SessionPageNoDeps, props)
      s.loaded("live", seen(lesson([beat(1)])))
        .expect(HtmlLocator.role("heading", { name: "Step 1" }))
        .toExist()
      expect(s.subscriptions.some((name) => name.startsWith("words"))).toBe(true)
      // Nothing can be pressed as an answer before the question is out.
      s.expect(button("You know it or you don't")).toBeAbsent()
      s.fireDocument("keydown", key(" ")).expect(Locator.text("Paused")).toExist()
      expect(s.subscriptions.some((name) => name.startsWith("words"))).toBe(false)
      s.fireDocument("keydown", key(" ")).expect(Locator.text("Paused")).toBeAbsent()
      // Three words of the caption, and three of the question.
      for (let word = 0; word < 6; word++) s.subscription("words", SessionMessage.SaidWord())
      expect(s.subscriptions.some((name) => name.startsWith("words"))).toBe(false)
      s.expect(button("You know it or you don't")).toExist()
      // Once it's all out, the same key says it again.
      s.fireDocument("keydown", key(" ")).expect(button("You know it or you don't")).toBeAbsent()
    })
  )

  it.effect("leaves the space bar to a control that has the keyboard", () =>
    Effect.gen(function* () {
      const s = yield* opened(seen(lesson([beat(1)])))
      const steer = button("Steer the tutor")
      s.expect(Locator.text("Say it again")).toExist()
      s.fire(steer, "focusin", { within: false }).fireDocument("keydown", key(" ")).expectIgnored()
      // Its hint goes, but not the line it was on, so what's being pressed doesn't move.
      s.expect(Locator.text("Say it again")).toBeAbsent().expect(Locator.className("c-sess-keys")).toExist()
      s.fire(steer, "focusout", { within: false, disabled: false })
        .fireDocument("keydown", key(" "))
        .expectDefaultPrevented()
    })
  )

  it.effect("goes back through the beats with the dots and the arrows, and returns to now with Escape", () =>
    Effect.gen(function* () {
      const s = yield* opened(seen(lesson([beat(1), beat(2), beat(3)])))
      const title = (name: string) => HtmlLocator.role("heading", { name })
      s.click(button("Step 1 of 3: Step 1"))
        .expect(title("Step 1"))
        .toExist()
        .expect(Locator.text("Viewing beat 1 of 3"))
        .toExist()
        // An earlier beat is only to look at.
        .expect(bar)
        .toBeAbsent()
        .fireDocument("keydown", key("ArrowRight"))
        .expect(title("Step 2"))
        .toExist()
        .fireDocument("keydown", key("ArrowLeft"))
        .expect(title("Step 1"))
        .toExist()
        .fireDocument("keydown", key("Escape"))
        .expect(title("Step 3"))
        .toExist()
        .expect(Locator.text("Viewing beat 1 of 3"))
        .toBeAbsent()
        .fireDocument("keydown", key("Escape"))
        .expectIgnored()
    })
  )

  it.effect("leaves someone who is looking back where they are when a new beat comes", () =>
    Effect.gen(function* () {
      const s = yield* opened(seen(lesson([beat(1), beat(2)])))
      s.click(button("Step 1 of 2: Step 1"))
        .loaded("live", seen(lesson([beat(1), beat(2), beat(3)])))
        .expect(HtmlLocator.role("heading", { name: "Step 1" }))
        .toExist()
        .click(button("Return to now"))
        .expect(HtmlLocator.role("heading", { name: "Step 3" }))
        .toExist()
      expect(s.subscriptions.some((name) => name.startsWith("words"))).toBe(true)
    })
  )

  it.effect("sends the part that was pressed with the words, then waits for the tutor", () =>
    Effect.gen(function* () {
      const s = yield* opened(seen(lesson([beat(1)])))
      s.click(button("You know it or you don't")).type(bar, "  You can half know it  ").click(button("Send"))
      expect(sentBy(s)).toEqual([
        {
          sessionId: "session-1",
          beatId: "beat-1",
          content: { pickedNodeId: "p1", text: "You can half know it" },
          again: null
        }
      ])
      s.resolve(SendAnswer, undefined)
      s.expect(Locator.text("Claude Code is thinking")).toExist().expect(bar).toHaveValue("")
      s.subscription("slow", SessionMessage.TookLong())
        .expect(Locator.text("Claude Code is still thinking. This one is taking longer."))
        .toExist()
        .loaded("live", seen(lesson([beat(1), beat(2)])))
        .expect(Locator.text("Claude Code is still thinking. This one is taking longer."))
        .toBeAbsent()
    })
  )

  it.effect("keeps the words when an answer doesn't arrive, and sends the same one again under its own id", () =>
    Effect.gen(function* () {
      const s = yield* opened(seen(lesson([beat(1)])))
      s.type(bar, "Half knowing").keydown(bar, "Enter")
      expect(sentBy(s)).toMatchObject([{ again: null }])
      s.fail(SendAnswer, new AnswerNotSent({ eventId, status: 0 }))
      s.expect(Locator.text("It didn't send. Check your connection, then send it again.")).toExist()
      s.expect(bar).toHaveValue("Half knowing").keydown(bar, "Enter")
      expect(sentBy(s)).toMatchObject([{ again: eventId }])
      s.fail(SendAnswer, new AnswerNotSent({ eventId, status: 0 }))
      // Another word makes it another answer.
      s.type(bar, "Half knowing it").keydown(bar, "Enter")
      expect(sentBy(s)).toMatchObject([{ again: null }])
      s.resolve(SendAnswer, undefined)
    })
  )

  it.effect("says what can't be sent before it sends it", () =>
    Effect.gen(function* () {
      const s = yield* opened(seen(lesson([beat(1)])))
      s.type(bar, "<b>No</b>").keydown(bar, "Enter")
      s.expect(Locator.text("Links, HTML and hidden characters can't be sent", { exact: false }))
        .toExist()
        .expectNone()
      s.type(bar, "a".repeat(601)).keydown(bar, "Enter")
      s.expect(Locator.text("That's more than 600 characters", { exact: false }))
        .toExist()
        .expectNone()
    })
  )

  it.effect("takes a choice as the answer, with no answer bar beside it", () =>
    Effect.gen(function* () {
      const choices = [
        { value: "taught", label: "He was taught it" },
        { value: "recalled", label: "He recalled it" }
      ]
      const asks = { _tag: "Choice", says: { text: "How did he know?" }, choices }
      const s = yield* opened(seen(lesson([beat(1, { ask: asks })])))
      s.expect(bar).toBeAbsent().expect(button("You know it or you don't")).toBeAbsent()
      s.click(button("He recalled it")).click(button("Send"))
      expect(sentBy(s)).toMatchObject([{ content: { pickedChoice: "recalled" } }])
      s.resolve(SendAnswer, undefined).expect(Locator.text("Claude Code is thinking")).toExist()
    })
  )

  it.effect("says it's offline once the socket drops, and goes on where it was once it's back", () =>
    Effect.gen(function* () {
      const live = seen(lesson([beat(1)]))
      const s = yield* HtmlScene.make(SessionPageNoDeps, props)
      const offline = Locator.text("You're offline. The session goes on once you're back.")
      // The first read comes before the socket opens, which is no loss.
      s.loaded("live", { ...live, connected: false })
        .expect(offline)
        .toBeAbsent()
      s.expect(Locator.text("Connecting")).toExist()
      s.loaded("live", live).fireDocument("keydown", key("ArrowRight")).type(bar, "Half")
      s.loaded("live", { ...live, connected: false })
        .expect(offline)
        .toExist()
        .expect(bar)
        .toHaveValue("Half")
      s.loaded("live", live).expect(offline).toBeAbsent().expect(bar).toHaveValue("Half")
      s.expect(button("You know it or you don't")).toExist()
    })
  )

  it.effect("says a level that moved during the lesson, and goes back to the course once the lesson is over", () =>
    Effect.gen(function* () {
      const s = yield* opened(seen(lesson([beat(1)])))
      const skills = teaching.skills.map((skill) => ({ ...skill, level: Level.make(skill.level + 1) }))
      const raised = { course: { ...teaching, skills: [teaching.skills[0]!, ...skills.slice(1)] } }
      s.loaded("live", seen(lesson([beat(1)]), raised))
        .expect(Locator.text("Validity went up to", { exact: false }))
        .toExist()
        .loaded("live", { course, stage: emptyStage(props.courseId), connected: true })
        .expect(HtmlLocator.role("heading", { name: "Logic" }))
        .toExist()
        .expect(Locator.text("No session right now. Ask your agent to teach this course, and it shows here."))
        .toExist()
    })
  )
})

describe("a diagram on the page", () => {
  const diagram = {
    _tag: "Diagram",
    label: "What the proof needs",
    nodes: [part("a", "Axiom"), part("b", "Lemma")],
    edges: [{ from: "a", to: "b" }],
    outline: [{ text: "Axiom", depth: 0 }],
    signals: {},
    board: { direction: "right" }
  }
  const live = seen(lesson([beat(1, { scene: diagram })]))

  it.effect("draws it on the board, with its parts there to press", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SessionPageNoDeps, props)
      s.loaded("live", live).keepPending("board").fireDocument("keydown", key("ArrowRight")).keepPending("board")
      s.expect(Locator.text("Loading What the proof needs")).toExist()
      const asked = s.queryInfo.find(({ name }) => name === "board")
      const spec = asked?.args as Parameters<typeof draw>[0]
      expect(spec).toMatchObject({ beat: "beat-1", board: { direction: "right" }, width: 680 })
      const board = yield* Effect.provideService(draw(spec), Text.TextMetrics, Text.metricsBuiltin)
      s.loaded("board", board)
        .expect(HtmlLocator.role("img", { name: "What the proof needs" }))
        .toExist()
        .click(button("Lemma"))
        .expect(button("Lemma"))
        .toHaveAttribute("aria-pressed", "true")
        // It goes with the answer.
        .type(bar, "This one")
        .keydown(bar, "Enter")
      expect(sentBy(s)).toMatchObject([{ content: { pickedNodeId: "b", text: "This one" } }])
      s.resolve(SendAnswer, undefined)
    })
  )

  it.effect("falls back to the plain graph and its outline when it can't be drawn", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SessionPageNoDeps, props)
      s.loaded("live", live).keepPending("board").fireDocument("keydown", key("ArrowRight")).keepPending("board")
      s.loadFailed("board", new BoardUndrawn({ problem: "too large" }))
        .expect(button("Lemma"))
        .toExist()
        .expect(Locator.text("In words"))
        .toExist()
    })
  )
})
