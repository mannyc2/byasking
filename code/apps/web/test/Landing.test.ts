import { afterEach, describe, expect, it, vi } from "@effect/vitest"
import { STARTER_LIBRARY } from "@tutor/course/seeds/library/index"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { button, heading, link, morning, open, openApp } from "./support/app.ts"

const nav = HtmlLocator.role("navigation", { name: "Main" })
const alert = HtmlLocator.role("alert")
const lesson = HtmlLocator.role("region", { name: "The lesson" })
const record = HtmlLocator.role("region", { name: "Your progress" })
const inLesson = (locator: Locator.Locator) => Locator.inside(lesson, locator)
const inRecord = (locator: Locator.Locator) => Locator.inside(record, locator)
const answer = HtmlLocator.role("textbox", { name: "Your answer" })
const tab = (name: string) => HtmlLocator.role("tab", { name })
/** A mark of the drawing in a state, and not a word of the caption tied to it. */
const marked = (state: string) => Locator.inside(Locator.tag("figure"), Locator.attr("data-state", state))
/** Words between two values with a mark for a separator: Decision 14 asks for each in its own place. */
const SEPARATED = /\S\s+(·|•|\||\/|—|–|-)\s+\S/

/** The Meno as the starter library publishes it, which is the course the page has to start. */
const meno = STARTER_LIBRARY.find(({ title }) => title.startsWith("Plato's Meno"))?.courseId

const signedOut = () => open("/welcome", { email: null }).layer
const preview = HtmlLocator.role("region", { name: "A preview of the stage" })
const inPreview = (locator: Locator.Locator) => Locator.inside(preview, locator)
const pageLinks = HtmlLocator.role("navigation", { name: "On this page" })
const pricing = (locator: Locator.Locator) => Locator.inside(Locator.attr("id", "pricing"), locator)

/** The page as read: the text of everything but the drawings' style sheets. */
const shownText = (root: {
  readonly text: () => string
  readonly all: (l: Locator.Locator) => ReadonlyArray<unknown>
}) =>
  root
    .all(Locator.tag("style"))
    .reduce<string>((text, style) => text.replace(Locator.textOf(style as never), ""), root.text())

const start = Effect.gen(function* () {
  yield* TestClock.setTime(morning)
  const play = yield* openApp
  yield* play.expect(heading("Teaches by asking.")).toExist()
  return play
})

describe("the landing page", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it.effect("draws its own page for a visitor: no nav, no banner, and a way to sign in", () =>
    Effect.gen(function* () {
      const play = yield* start
      expect(play.root.head().title).toBe("Learn by being asked in Socratic tutor")
      yield* play.expect(nav).toBeAbsent()
      yield* play.expect(alert).toBeAbsent()
      yield* play.expect(HtmlLocator.role("main")).toHaveAttributes({ id: "main", tabindex: "-1" })
      yield* play
        .expect(Locator.inside(HtmlLocator.role("banner"), link("Sign in")))
        .toHaveAttributes({ href: "/sign-in?return_to=%2F", rel: "external" })
      yield* play.expect(button("Try a lesson here")).toExist()
      yield* play.expect(button("Connect Claude Code")).toExist()
      yield* play.expect(heading("Try a lesson from the Meno")).toExist()
      yield* play.expect(heading("One record, wherever you learn")).toExist()
      yield* play.expect(heading("Your learning stays yours")).toExist()
      yield* play.expect(heading("Free to learn, and open to read")).toExist()
      expect(shownText(play.root).match(SEPARATED)?.[0]).toBeUndefined()
    }).pipe(Effect.provide(signedOut()))
  )

  it.effect("offers a signed-in learner their reviews instead of sign-in, still without the app's nav", () =>
    Effect.gen(function* () {
      const play = yield* start
      yield* play.expect(nav).toBeAbsent()
      yield* play.expect(link("Go to today's reviews")).toHaveCount(2)
      yield* play.expect(link("Sign in")).toBeAbsent()
    }).pipe(Effect.provide(open("/welcome").layer))
  )

  it.effect("takes the lesson's button to the lesson, and Connect to the Claude Code tab", () =>
    Effect.gen(function* () {
      const play = yield* start
      yield* play.click(button("Try a lesson here"))
      yield* play.expect(HtmlLocator.role("region", { name: "Try a lesson from the Meno" })).toBeFocused()
      yield* play.click(tab("Terminal"))
      yield* play.expect(tab("Terminal")).toHaveAttributes({ "aria-selected": "true" })
      yield* play.click(button("Connect Claude Code"))
      yield* play.expect(HtmlLocator.role("region", { name: "Ways to learn" })).toBeFocused()
      yield* play.expect(tab("Claude Code")).toHaveAttributes({ "aria-selected": "true" })
    }).pipe(Effect.provide(signedOut()))
  )

  it.effect("keeps the page's sections a press away, from a bar that stays", () =>
    Effect.gen(function* () {
      const play = yield* start
      for (const [name, href] of [
        ["Try it", "#try"],
        ["Ways to learn", "#connect"],
        ["Your data", "#trust"],
        ["Pricing", "#pricing"]
      ] as const) {
        yield* play.expect(Locator.inside(pageLinks, link(name))).toHaveAttributes({ href })
      }
      yield* play.expect(link("Socratic tutor")).toHaveAttributes({ href: "#main" })
      yield* play.expect(HtmlLocator.role("list", { name: "What the tutor does" })).toExist()
    }).pipe(Effect.provide(signedOut()))
  )

  it.effect("shows the stage on the first screen, in three modes a visitor can press", () =>
    Effect.gen(function* () {
      const play = yield* start
      yield* play.expect(inPreview(tab("Geometry"))).toHaveAttributes({ "aria-selected": "true" })
      yield* play.expect(inPreview(tab("Code"))).toHaveAttributes({ "aria-selected": "false" })
      // A phrase of the caption and the part of the drawing it names light each other.
      const drawing = inPreview(
        HtmlLocator.role("img", { name: "A square with sides of 2, its diagonal drawn across it" })
      )
      yield* play.expect(drawing).toHaveAttributes({ "data-lit": "diagonal" })
      yield* play.expect(inPreview(button("the first square's diagonal"))).toHaveAttributes({ "aria-pressed": "true" })
      yield* play.click(inPreview(button("the tilted square holds 8")))
      yield* play.expect(inPreview(button("the tilted square holds 8"))).toHaveAttributes({ "aria-pressed": "true" })
      yield* play.expect(inPreview(button("the first square's diagonal"))).toHaveAttributes({ "aria-pressed": "false" })
      yield* play
        .expect(
          inPreview(HtmlLocator.role("img", { name: "A tilted square on the diagonal, made of four half squares" }))
        )
        .toHaveAttributes({ "data-lit": "tilted" })
      // The code walks a step at a time, its caption with it.
      yield* play.click(inPreview(tab("Code")))
      yield* play.expect(inPreview(button("Step 1"))).toHaveAttributes({ "aria-pressed": "true" })
      yield* play.expect(inPreview(Locator.text("holds 4. What side holds", { exact: false }))).toExist()
      yield* play.click(inPreview(button("Step 3")))
      yield* play.expect(inPreview(button("Step 3"))).toHaveAttributes({ "aria-pressed": "true" })
      yield* play.expect(inPreview(button("Step 1"))).toHaveAttributes({ "aria-pressed": "false" })
      yield* play.expect(inPreview(Locator.text("squared is 8", { exact: false }))).toExist()
      expect(shownText(play.root).match(SEPARATED)?.[0]).toBeUndefined()
      // A premise pressed is asked about, with a question and not a verdict.
      yield* play.click(inPreview(tab("Argument")))
      yield* play.expect(inPreview(Locator.text("Press a premise, and the tutor asks about it."))).toExist()
      yield* play.click(inPreview(button("If you know it, you need not seek it.")))
      yield* play
        .expect(inPreview(button("If you know it, you need not seek it.")))
        .toHaveAttributes({ "aria-pressed": "true" })
      yield* play
        .expect(inPreview(Locator.text("Is knowing it the same as being able to say it?", { exact: false })))
        .toExist()
      yield* play.click(inPreview(button("If you don't, you won't know it when you find it.")))
      yield* play
        .expect(inPreview(Locator.text("Did the boy know the diagonal when he found it?", { exact: false })))
        .toExist()
      expect(shownText(play.root).match(SEPARATED)?.[0]).toBeUndefined()
    }).pipe(Effect.provide(signedOut()))
  )

  it.effect("signs a visitor in to the EU when they pick it, on every way to sign in", () =>
    Effect.gen(function* () {
      const play = yield* start
      const where = HtmlLocator.role("radiogroup", { name: "Where your record is kept" })
      yield* play.expect(Locator.inside(where, HtmlLocator.role("radio", { name: "Global" }))).toHaveAttributes({
        "aria-checked": "true"
      })
      yield* play.expect(link("Sign in with this choice")).toHaveAttributes({ href: "/sign-in?return_to=%2F" })
      yield* play.click(Locator.inside(where, HtmlLocator.role("radio", { name: "EU" })))
      yield* play.expect(Locator.inside(where, HtmlLocator.role("radio", { name: "EU" }))).toHaveAttributes({
        "aria-checked": "true"
      })
      yield* play
        .expect(link("Sign in with this choice"))
        .toHaveAttributes({ href: "/sign-in?return_to=%2F&jurisdiction=e", rel: "external" })
      yield* play
        .expect(Locator.inside(HtmlLocator.role("banner"), link("Sign in")))
        .toHaveAttributes({ href: "/sign-in?return_to=%2F&jurisdiction=e" })
      yield* play
        .expect(pricing(link("Sign in to choose Hosted")))
        .toHaveAttributes({ href: "/sign-in?return_to=%2Fsettings%3Ftab%3Dbilling&jurisdiction=e" })
    }).pipe(Effect.provide(signedOut()))
  )

  it.effect("prices both plans without made-up numbers, with a way in from each", () =>
    Effect.gen(function* () {
      const play = yield* start
      yield* play.expect(pricing(heading("Free"))).toExist()
      yield* play.expect(pricing(heading("Hosted"))).toExist()
      yield* play.expect(pricing(link("Start free"))).toHaveAttributes({ href: "/sign-in?return_to=%2F" })
      expect(Locator.textOf(play.root.all(Locator.attr("id", "pricing"))[0] as never)).not.toMatch(/[$€£]\d/)
    }).pipe(Effect.provide(signedOut()))
  )

  it.effect("sends a signed-in learner from the plans to their courses and to Plan & billing", () =>
    Effect.gen(function* () {
      const play = yield* start
      yield* play.expect(pricing(link("Open your courses"))).toHaveAttributes({ href: "/courses" })
      yield* play.expect(pricing(link("See Plan & billing"))).toHaveAttributes({ href: "/settings?tab=billing" })
      yield* play.expect(HtmlLocator.role("radiogroup", { name: "Where your record is kept" })).toBeAbsent()
    }).pipe(Effect.provide(open("/welcome").layer))
  )

  it.effect("asks first, with a square of 2 drawn, and the level where it starts", () =>
    Effect.gen(function* () {
      const play = yield* start
      yield* play.expect(HtmlLocator.role("img", { name: "A square with sides of 2" })).toExist()
      yield* play.expect(marked("link1")).toHaveCount(1)
      yield* play
        .expect(inLesson(Locator.text("What side would give a square twice as big", { exact: false })))
        .toExist()
      yield* play.expect(HtmlLocator.role("group", { name: "What side would give a square twice as big?" })).toExist()
      yield* play.expect(inRecord(Locator.text("Level 1: recognises it"))).toExist()
      yield* play.expect(inRecord(heading("What the tutor would keep"))).toBeAbsent()
    }).pipe(Effect.provide(signedOut()))
  )

  it.effect("draws a side of 4 as the learner's own square, counts it in conflict, and states its reading", () =>
    Effect.gen(function* () {
      const play = yield* start
      yield* play.click(button("4"))
      yield* play.expect(HtmlLocator.role("img", { name: "Your square with sides of 4" })).toExist()
      yield* play.expect(marked("own")).toExist()
      yield* play.expect(marked("conflict")).toHaveCount(2)
      yield* play
        .expect(inLesson(Locator.text("A side of 4 makes 16 small squares, not 8.", { exact: false })))
        .toExist()
      // The reading is the tutor's guess, said as one, with its reading changeable and undoable.
      yield* play.expect(Locator.text("I read that as doubling the side doubles the area.", { exact: false })).toExist()
      yield* play.click(button("Change"))
      yield* play.click(button("Any longer side will do"))
      yield* play.expect(Locator.text("any longer side will do", { exact: false })).toExist()
      yield* play.expect(Locator.text("A longer side does make it bigger", { exact: false })).toExist()
      yield* play.click(button("Undo"))
      yield* play.expect(Locator.text("Doubling the side doubles the width and the height", { exact: false })).toExist()
      // The level hasn't moved on a miss.
      yield* play.expect(inRecord(Locator.text("Level 1: recognises it"))).toExist()
    }).pipe(Effect.provide(signedOut()))
  )

  it.effect("says why it reads the miss that way, from the Meno, and drops the reading when it isn't meant", () =>
    Effect.gen(function* () {
      const play = yield* start
      yield* play.click(button("4"))
      yield* play.click(button("Actions for the tutor's reading"))
      yield* play.click(HtmlLocator.role("menuitem", { name: "Why the tutor thinks this" }))
      yield* play.expect(Locator.text("“Clearly, Socrates, it will be double.”", { exact: false })).toExist()
      yield* play
        .expect(
          Locator.text("“He only guesses that because the square is double, the line is double.”", { exact: false })
        )
        .toExist()
      yield* play.expect(Locator.text("Meno 82e", { exact: false })).toExist()
      yield* play.click(button("Close"))
      yield* play.expect(Locator.text("Meno 82e", { exact: false })).toBeAbsent()
      yield* play.click(button("Actions for the tutor's reading"))
      yield* play.click(HtmlLocator.role("menuitem", { name: "Not what I meant" }))
      yield* play.expect(Locator.text("I read that as", { exact: false })).toBeAbsent()
    }).pipe(Effect.provide(signedOut()))
  )

  it.effect("finds the diagonal after a miss: level 2, rated hard, reviewed in 2 days", () =>
    Effect.gen(function* () {
      const play = yield* start
      yield* play.click(button("3"))
      yield* play.expect(inLesson(Locator.text("A side of 3 makes 9 small squares", { exact: false }))).toExist()
      yield* play.click(button("The diagonal"))
      yield* play.expect(HtmlLocator.role("img", { name: "The square on the diagonal" })).toExist()
      yield* play.expect(marked("agree")).toExist()
      yield* play.expect(marked("conflict")).toBeAbsent()
      yield* play.expect(inRecord(Locator.text("Level 2: explains it with help"))).toHaveCount(2)
      yield* play.expect(inRecord(heading("What the tutor would keep"))).toExist()
      yield* play.expect(inRecord(Locator.text("Hard, since it took another question"))).toExist()
      yield* play.expect(inRecord(Locator.text("in 2 days"))).toExist()
      // The choices are gone: the lesson is done.
      yield* play.expect(answer).toBeAbsent()
      yield* play
        .expect(inRecord(link("Sign in to start the Meno course")))
        .toHaveAttributes({ href: `/sign-in?return_to=%2Fcourses%3Fstart%3D${meno}`, rel: "external" })
      expect(shownText(play.root).match(SEPARATED)?.[0]).toBeUndefined()
      yield* play.click(button("Start over"))
      yield* play.expect(HtmlLocator.role("img", { name: "A square with sides of 2" })).toExist()
      yield* play.expect(inRecord(Locator.text("Level 1: recognises it"))).toExist()
    }).pipe(Effect.provide(signedOut()))
  )

  it.effect("finds it at the first try, typed: rated good, reviewed in 3 days, and the course started directly", () =>
    Effect.gen(function* () {
      const play = yield* start
      yield* play.type(answer, "the diagonal")
      yield* play.keydown(answer, "Enter")
      yield* play.expect(inRecord(Locator.text("Good, at the first try"))).toExist()
      yield* play.expect(inRecord(Locator.text("in 3 days"))).toExist()
      yield* play.expect(inRecord(link("Start the Meno course"))).toHaveAttributes({ href: `/courses?start=${meno}` })
    }).pipe(Effect.provide(open("/welcome").layer))
  )

  it.effect("reads typed sides, and says why when it can't take one", () =>
    Effect.gen(function* () {
      const play = yield* start
      yield* play.type(answer, "a banana")
      yield* play.keydown(answer, "Enter")
      yield* play.expect(inLesson(Locator.text("a banana", { exact: false }))).toExist()
      yield* play.expect(HtmlLocator.role("img", { name: "A square with sides of 2" })).toExist()
      yield* play.type(answer, "twice as long")
      yield* play.keydown(answer, "Enter")
      yield* play.expect(HtmlLocator.role("img", { name: "Your square with sides of 4" })).toExist()
      yield* play.type(answer, "2.83")
      yield* play.keydown(answer, "Enter")
      yield* play.expect(inRecord(heading("What the tutor would keep"))).toExist()
    }).pipe(Effect.provide(signedOut()))
  )

  it.effect("shows each way in, with what to copy, and says when it's copied", () => {
    const copied: Array<string> = []
    vi.stubGlobal("navigator", { clipboard: { writeText: (text: string) => Promise.resolve(void copied.push(text)) } })
    return Effect.gen(function* () {
      const play = yield* start
      yield* play.expect(tab("Claude Code")).toHaveAttributes({ "aria-selected": "true" })
      yield* play.expect(Locator.text("claude mcp add --transport http tutor https://tutor.test/mcp")).toExist()
      yield* play.click(button("Copy"))
      expect(copied).toEqual(["claude mcp add --transport http tutor https://tutor.test/mcp"])
      yield* play.expect(button("Copied")).toExist()
      yield* TestClock.adjust("2 seconds")
      yield* play.expect(button("Copy")).toExist()
      for (const name of ["claude.ai", "Terminal", "iPhone", "In the browser"]) {
        yield* play.click(tab(name))
        yield* play.expect(tab(name)).toHaveAttributes({ "aria-selected": "true" })
        expect(shownText(play.root).match(SEPARATED)?.[0], name).toBeUndefined()
      }
      yield* play.click(tab("Terminal"))
      yield* play.expect(Locator.text("WDJB-MJHT", { exact: false })).toExist()
    }).pipe(Effect.provide(signedOut()))
  })
})
