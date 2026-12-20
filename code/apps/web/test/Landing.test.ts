import { afterEach, describe, expect, it, vi } from "@effect/vitest"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { button, heading, link, morning, open, openApp } from "./support/app.ts"

const nav = HtmlLocator.role("navigation", { name: "Main" })
const alert = HtmlLocator.role("alert")
const lesson = HtmlLocator.role("region", { name: "The lesson" })
const record = HtmlLocator.role("region", { name: "Your record" })
const inLesson = (locator: Locator.Locator) => Locator.inside(lesson, locator)
const inRecord = (locator: Locator.Locator) => Locator.inside(record, locator)
const answer = HtmlLocator.role("textbox", { name: "Your answer" })
const tab = (name: string) => HtmlLocator.role("tab", { name })
/** A mark of the drawing in a state, and not a word of the caption tied to it. */
const marked = (state: string) => Locator.inside(Locator.tag("figure"), Locator.attr("data-state", state))
/** Words between two values with a mark for a separator: Decision 14 asks for each in its own place. */
const SEPARATED = /\S\s+(·|•|\||\/|—|–|-)\s+\S/

const signedOut = () => open("/welcome", { email: null }).layer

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
      yield* play.expect(button("Try a 60-second lesson")).toExist()
      yield* play.expect(button("Connect Claude Code")).toExist()
      yield* play.expect(heading("Try a lesson from the Meno")).toExist()
      yield* play.expect(heading("One store, wherever you learn")).toExist()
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
      yield* play.click(button("Try a 60-second lesson"))
      yield* play.expect(HtmlLocator.role("region", { name: "Try a lesson from the Meno" })).toBeFocused()
      yield* play.click(tab("Terminal"))
      yield* play.expect(tab("Terminal")).toHaveAttributes({ "aria-selected": "true" })
      yield* play.click(button("Connect Claude Code"))
      yield* play.expect(HtmlLocator.role("region", { name: "Ways to learn" })).toBeFocused()
      yield* play.expect(tab("Claude Code")).toHaveAttributes({ "aria-selected": "true" })
    }).pipe(Effect.provide(signedOut()))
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
        .toHaveAttributes({ href: "/sign-in?return_to=%2Fcourses%3Fstart%3Dplato-meno", rel: "external" })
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
      yield* play.submit(answer)
      yield* play.expect(inRecord(Locator.text("Good, at the first try"))).toExist()
      yield* play.expect(inRecord(Locator.text("in 3 days"))).toExist()
      yield* play
        .expect(inRecord(link("Start the Meno course")))
        .toHaveAttributes({ href: "/courses?start=plato-meno" })
    }).pipe(Effect.provide(open("/welcome").layer))
  )

  it.effect("reads typed sides, and says why when it can't take one", () =>
    Effect.gen(function* () {
      const play = yield* start
      yield* play.type(answer, "a banana")
      yield* play.submit(answer)
      yield* play.expect(inLesson(Locator.text("a banana", { exact: false }))).toExist()
      yield* play.expect(HtmlLocator.role("img", { name: "A square with sides of 2" })).toExist()
      yield* play.type(answer, "twice as long")
      yield* play.submit(answer)
      yield* play.expect(HtmlLocator.role("img", { name: "Your square with sides of 4" })).toExist()
      yield* play.type(answer, "2.83")
      yield* play.submit(answer)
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
