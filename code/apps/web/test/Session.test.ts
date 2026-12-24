import { describe, expect, it } from "@effect/vitest"
import { DateTime, Effect, Layer, PubSub, Schema, Stream } from "effect"
import { SecureRandom } from "effect/crypto"
import { TestClock } from "effect/testing"
import { Router } from "effect/ui"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { ShowBeat, UpdateStage } from "@tutor/core/capabilities/stage"
import { StageStore } from "@tutor/core/ports/StageStore"
import { CourseView } from "@tutor/core/views"
import { CourseId, SessionHandle, SkillId } from "@tutor/domain"
import { sessionLayer, SessionPageNoDeps } from "../src/pages/Session.ts"
import { AppRoute } from "../src/routes.ts"
import { ApiFailed } from "@tutor/core/client"
import { HostedTurns } from "../src/session/agentStream.ts"
import { courses, dueReviews, geometry } from "./support/api.ts"
import { button, goTo, heading, morning, open, openApp } from "./support/app.ts"
import { Standing } from "./support/standing.ts"
import { SessionFeed } from "@tutor/client/stage"
import { MemoryStage } from "../../../packages/core/test/memoryStage.ts"

const moved = { _tag: "ProjectionChanged", courseId: "geometry", seq: 2 }

describe("a session on the page", () => {
  it.effect("says it's connecting while its socket is away, with the course still showing", () => {
    const { layer, sockets } = open("/session/geometry")
    return Effect.gen(function* () {
      const play = yield* openApp
      yield* play.expect(Locator.text("Live")).toExist()
      sockets[0]?.drops()
      yield* play.expect(Locator.text("Connecting")).toExist()
      yield* play.expect(Locator.text("Live")).toBeAbsent()
      yield* play.expect(HtmlLocator.role("img", { name: /level 3 of 5/ })).toExist()
      yield* TestClock.adjust("1 second")
      yield* play.expect(Locator.text("Live")).toExist()
      expect(sockets.length).toBe(2)
    }).pipe(Effect.provide(layer))
  })

  it.effect("makes the pages behind it read again, so the way back shows what the session did", () => {
    const answers: Record<string, () => Response> = {}
    const { layer, sockets } = open("/", { answers })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("2 reviews are due")).toExist()
      yield* goTo(AppRoute.Session({ params: { courseId: CourseId.make("geometry") } }))
      yield* play.expect(HtmlLocator.role("img", { name: /level 3 of 5/ })).toExist()

      const skills = geometry.skills.map((skill) => ({ ...skill, level: 4 }))
      answers["/api/courses/geometry"] = () => Response.json({ ...geometry, skills })
      answers["/api/courses"] = () =>
        Response.json({ courses: courses.courses.map((course, i) => ({ ...course, due: i === 0 ? 1 : 0 })) })
      answers["/api/reviews/due"] = () => Response.json({ ...dueReviews, dueNow: dueReviews.dueNow.slice(1) })
      sockets[0]?.says(moved)
      yield* TestClock.adjust("1 millis")
      yield* play.expect(HtmlLocator.role("img", { name: /level 4 of 5/ })).toExist()
      // Well inside the ten seconds the pages trust what they read.
      yield* goTo(AppRoute.Today())
      yield* play.expect(heading("1 review is due")).toExist()
    }).pipe(Effect.provide(layer))
  })
})

const courseId = CourseId.make("geometry")
const sessionId = SessionHandle.make("session-1")
const course = Schema.decodeSync(Schema.toCodecJson(CourseView))(geometry)
const eventId = (n: number) => `0196f1a4-0000-7000-8000-00000000000${n}`
const part = (id: string, text: string, over: Record<string, unknown> = {}) => ({ id, text, madeBy: "source", ...over })

/** What a tutor sends with `show_beat`. */
const shows = (n: number, title: string) =>
  Schema.decodeUnknownSync(ShowBeat)({
    eventId: eventId(n),
    sessionId,
    skillId: "area",
    title,
    scene: {
      _tag: "ArgumentMap",
      label: "The doubled square",
      layout: "converging",
      premises: [
        part("p1", "Twice the side"),
        part("p2", "Four times the area", { madeBy: "tutor", why: "You drew four of them." })
      ],
      conclusion: part("c", "So the side isn't doubled")
    },
    captions: [{ text: "Look at the square." }],
    ask: { _tag: "Stage", says: { text: "What breaks?" } },
    citations: [{ label: "82e", title: "Meno 82e", passage: "And how much is four times four?" }]
  })

/** Our own tutor, for a lesson it has no part in. */
const noTurns = Layer.succeed(HostedTurns, { turn: () => Stream.never })

/** The page over a stage that really keeps its beats, with the test as the tutor. */
const lesson = Effect.gen(function* () {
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
  yield* store.showBeat(shows(1, "The square"))
  // Built in the test's own scope, so the page stays live after it opens.
  const services = yield* Layer.build(
    sessionLayer.pipe(Layer.provide([feed, noTurns, SecureRandom.layerWebCrypto]), Layer.merge(Standing))
  )
  const play = yield* HtmlPlay.make(SessionPageNoDeps, { courseId }).pipe(Effect.provide(services))
  // Seven words at 250 a minute.
  yield* TestClock.adjust("2 seconds")
  return { play, store, tell }
}).pipe(
  Effect.provide(
    MemoryStage([{ sessionId, courseId, skills: [SkillId.make("area")] }]).pipe(
      Layer.merge(TestHost.layer()),
      Layer.merge(Router.memory({ routes: AppRoute })),
      Layer.merge(DateTime.layerCurrentZoneNamed("Europe/Athens"))
    )
  )
)

const bar = HtmlLocator.role("textbox", { name: "Your answer" })
const item = (name: string) => HtmlLocator.role("menuitem", { name })

describe("a lesson from its first beat to the next", () => {
  it.effect("takes an answer to the tutor, puts it on the map, and moves on with the tutor's next beat", () =>
    Effect.gen(function* () {
      const { play, store, tell } = yield* lesson
      yield* play.expect(heading("The square")).toExist()
      yield* play.click(button("Twice the side"))
      yield* play.type(bar, "The area grows faster")
      yield* play.click(HtmlLocator.role("radio", { name: "High" }))
      yield* play.click(button("Send"))
      yield* play.expect(Locator.text("Cursor is thinking")).toExist()
      expect((yield* store.readAnswer({ sessionId })).answer).toMatchObject({
        pickedNodeId: "p1",
        text: "The area grows faster",
        confidence: "high"
      })
      // It joins the map as the learner's own, under what they pressed.
      yield* play.expect(button("Actions for The area grows faster")).toExist()

      yield* tell(store.showBeat(shows(2, "The diagonal")))
      yield* TestClock.adjust("1 millis")
      yield* play.expect(heading("The diagonal")).toExist()
      yield* play.expect(Locator.text("Cursor is thinking")).toBeAbsent()
      yield* play.expect(bar).toHaveValue("")
      yield* play.click(button("Step 1 of 2: The square"))
      yield* play.expect(heading("The square")).toExist()
      yield* play.press("Escape")
      yield* play.expect(heading("The diagonal")).toExist()
    })
  )

  it.effect("draws what the tutor marks on the beat that's up, without saying it again", () =>
    Effect.gen(function* () {
      const { play, store, tell } = yield* lesson
      const { beats } = yield* store.courseStage({ courseId })
      const marks = { eventId: eventId(5), sessionId, beatId: beats[0]?.beatId, signals: [] }
      const marked = { ...marks, signals: [{ part: "p1", signal: { state: "conflict" } }] }
      yield* play.expect(button("Twice the side")).toHaveAttribute("data-state", false)
      yield* tell(Effect.flatMap(Schema.decodeUnknownEffect(UpdateStage)(marked), store.updateStage))
      yield* TestClock.adjust("1 millis")
      yield* play.expect(button("Twice the side")).toHaveAttribute("data-state", "conflict")
    })
  )

  it.effect("opens a panel of the beats so far and what the stage quotes, and replays a beat from it", () =>
    Effect.gen(function* () {
      const { play, store, tell } = yield* lesson
      const panel = HtmlLocator.role("complementary", { name: "Beats and sources" })
      const inPanel = (locator: Locator.Locator) => Locator.inside(panel, locator)
      // Shut at first, so the stage has the whole width.
      yield* play.expect(panel).toBeAbsent()
      yield* tell(store.showBeat(shows(2, "The diagonal")))
      yield* TestClock.adjust("1 millis")
      yield* play.click(button("Panel"))
      yield* play.expect(button("Panel")).toHaveAttribute("aria-pressed", "true")
      yield* play.expect(inPanel(HtmlLocator.role("tab", { name: "Beats 2" }))).toHaveAttribute("aria-selected", "true")
      const first = inPanel(HtmlLocator.role("button", { name: /^The square/ }))
      const latest = inPanel(HtmlLocator.role("button", { name: /^The diagonal/ }))
      yield* play.expect(latest).toHaveAttribute("aria-current", "step")
      yield* play.click(first)
      yield* play.expect(heading("The square")).toExist()
      yield* play.expect(first).toHaveAttribute("aria-current", "step")

      yield* play.click(inPanel(HtmlLocator.role("tab", { name: "Source 1" })))
      yield* play.expect(inPanel(Locator.text("Meno 82e"))).toExist()
      yield* play.expect(inPanel(Locator.text("“And how much is four times four?”"))).toExist()
      yield* play.click(button("Panel"))
      yield* play.expect(panel).toBeAbsent()
    })
  )

  it.effect("steers the tutor from the menu", () =>
    Effect.gen(function* () {
      const { play, store } = yield* lesson
      yield* play.click(button("Steer the tutor"))
      yield* play.click(item("Just tell me"))
      yield* play.expect(Locator.text("You asked to just be told.")).toExist()
      expect((yield* store.readAnswer({ sessionId })).steer?.signal).toBe("just_tell_me")
    })
  )

  it.effect("gives the tutor's reason for a part, and what it rests on, from that part's menu", () =>
    Effect.gen(function* () {
      const { play } = yield* lesson
      yield* play.click(button("Actions for Four times the area"))
      yield* play.click(item("Why the tutor thinks this"))
      yield* play.expect(Locator.text("You drew four of them.")).toExist()
      yield* play.expect(Locator.text("“And how much is four times four?”")).toExist()
    })
  )

  it.effect("starts the words that ask the tutor to take its own part back", () =>
    Effect.gen(function* () {
      const { play } = yield* lesson
      yield* play.click(button("Actions for Four times the area"))
      yield* play.click(item("Not what I meant"))
      yield* play.expect(bar).toHaveValue("That's not what I meant.")
      yield* play.expect(button("Four times the area")).toHaveAttribute("aria-pressed", "true")
    })
  )

  it.effect("lets learners change what they put on the map, and take it off", () =>
    Effect.gen(function* () {
      const { play, store } = yield* lesson
      const own = Effect.map(store.listOwnNodes({ courseId }), (nodes) => nodes.map(({ text, under }) => [under, text]))
      yield* play.click(button("Twice the side"))
      yield* play.type(bar, "Not twise")
      yield* play.click(button("Send"))
      yield* play.click(button("Actions for Not twise"))
      yield* play.click(item("Edit"))
      yield* play.expect(bar).toHaveValue("Not twise")
      yield* play.type(bar, "Not twice")
      yield* play.click(button("Send"))
      // The new words stand where the old ones did.
      expect(yield* own).toEqual([["p1", "Not twice"]])
      yield* play.click(button("Actions for Not twice"))
      yield* play.click(item("Remove"))
      expect(yield* own).toEqual([])
      yield* play.expect(button("Actions for Not twice")).toBeAbsent()
    })
  )
})
