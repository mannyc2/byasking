import { describe, expect, it } from "@effect/vitest"
import { Deferred, Effect } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { afterEach, vi } from "vitest"
import { CourseId } from "@tutor/domain"
import { AppRoute } from "../src/routes.ts"
import { SIGNED_IN_KEY } from "../src/services/signedInBefore.ts"
import { BOOKMARK_HEADER } from "@tutor/client/bookmark"
import { BOOKMARK, button, goTo, heading, inPage, link, morning, open, openApp } from "./support/app.ts"

const alert = HtmlLocator.role("alert")
const nav = HtmlLocator.role("navigation", { name: "Main" })
const inNav = (name: string) => Locator.inside(nav, link(name))

/** A browser that noted at its last visit whether someone was signed in. The second visit is the one being tested. */
const browserThatKept = (note: "yes" | "no" | undefined) => {
  const kept = new Map<string, string>(note === undefined ? [] : [[SIGNED_IN_KEY, note]])
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value)
  })
  return kept
}

afterEach(() => void vi.unstubAllGlobals())

describe("App", () => {
  it.effect("opens on today's reviews, and moves to the course that was asked for", () => {
    const { api, layer } = open("/")
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Today")).toExist()
      yield* play.expect(heading("2 reviews are due")).toExist()
      expect(play.root.head().title).toBe("Today in Socratic tutor")

      yield* play.expect(inPage(link("Logic"))).toHaveAttributes({ href: "/courses/logic" })
      yield* play.expect(inPage(link("Geometry"))).toHaveAttributes({ href: "/courses/geometry" })
      yield* goTo(AppRoute.Course({ params: { courseId: CourseId.make("geometry") } }))
      yield* play.expect(heading("Geometry")).toExist()
      // Geometry's own skill, linked to its page, and not Logic's.
      yield* play.expect(link("Area")).toHaveAttributes({ href: "/courses/geometry/skills/area" })
      yield* play.expect(Locator.text("Truth tables")).toBeAbsent()
      expect(play.root.head().title).toBe("Geometry in Socratic tutor")
      // The pages share one client, so the second page's read carries the first one's bookmark.
      expect(api.requests.find(({ path }) => path === "/api/courses/geometry")).toMatchObject({
        headers: { [BOOKMARK_HEADER]: BOOKMARK }
      })
    }).pipe(Effect.provide(layer))
  })

  it.effect("gives a session the whole window, and a socket of its own", () => {
    const { layer, sockets } = open("/")
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Today")).toExist()
      expect(sockets).toEqual([])
      yield* goTo(AppRoute.Session({ params: { courseId: CourseId.make("geometry") } }))
      yield* play.expect(heading("Geometry")).toExist()
      // Only the session's page says who is teaching, and only it dials a socket.
      yield* play.expect(Locator.text("Cursor is teaching this course.")).toExist()
      yield* play.expect(Locator.text("Live")).toExist()
      expect(sockets.map(({ url }) => url)).toEqual(["wss://tutor.test/api/live?course=geometry"])
      yield* play.expect(nav).toBeAbsent()
    }).pipe(Effect.provide(layer))
  })

  it.effect("marks the page that's open in the nav, counts what's due, and can skip to the page", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(inNav("Settings")).toHaveAttributes({ href: "/settings", "aria-current": "page" })
      yield* play.expect(inNav("Courses")).toHaveAttributes({ href: "/courses" })
      yield* play.expect(inNav("Studio")).toBeAbsent()
      yield* play.expect(inNav("History")).toHaveAttributes({ href: "/history" })
      // The count is drawn as a number, and said with what it counts.
      yield* play.expect(inNav("Today, 2 due")).toHaveAttributes({ href: "/" })
      yield* play.expect(link("Skip to the page")).toHaveAttributes({ href: "#main" })
      yield* play.expect(HtmlLocator.role("main")).toHaveAttributes({ id: "main", tabindex: "-1" })
      // An open course is marked by its own link, not by the way to all of them.
      yield* goTo(AppRoute.Course({ params: { courseId: CourseId.make("logic") } }))
      const mine = HtmlLocator.role("navigation", { name: "Your courses" })
      yield* play
        .expect(Locator.inside(mine, HtmlLocator.role("link", { name: /^Logic/ })))
        .toHaveAttributes({ "aria-current": "page" })
      yield* play.expect(inNav("Courses")).toHaveAttribute("aria-current", false)
      yield* goTo(AppRoute.Today())
      yield* play.expect(inNav("Today, 2 due")).toHaveAttributes({ "aria-current": "page" })
    }).pipe(Effect.provide(open("/settings").layer))
  )

  it.effect("sends old links to the studio's own page to Courses, and opens a course's editor as part of it", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Courses")).toExist()
      yield* play.expect(inNav("Courses")).toHaveAttributes({ "aria-current": "page" })
      yield* goTo(AppRoute.StudioCourse({ params: { courseId: CourseId.make("logic") } }))
      yield* play.expect(heading("Edit Logic")).toExist()
      expect(play.root.head().title).toBe("Edit Logic in Socratic tutor")
      yield* play.expect(link("Back to the course")).toHaveAttributes({ href: "/courses/logic" })
      yield* play.expect(button("Edit Truth tables")).toExist()
      // The course stays marked as the one that's open.
      const mine = HtmlLocator.role("navigation", { name: "Your courses" })
      yield* play
        .expect(Locator.inside(mine, HtmlLocator.role("link", { name: /^Logic/ })))
        .toHaveAttributes({ "aria-current": "page" })
    }).pipe(Effect.provide(open("/studio").layer))
  )

  it.effect("draws the front door without the app's frame, signed in or not, and goes into the app from it", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Teaches by asking.")).toExist()
      yield* play.expect(nav).toBeAbsent()
      yield* play.expect(alert).toBeAbsent()
      yield* play.expect(link("Skip to the page")).toBeAbsent()
      yield* goTo(AppRoute.Today())
      yield* play.expect(heading("Today")).toExist()
      yield* play.expect(nav).toBeAbsent()
      yield* play.expect(alert).toHaveText("Sign in to see your courses.")
    }).pipe(Effect.provide(open("/welcome", { email: null }).layer))
  )

  it.effect.each([
    { before: undefined, email: null, waiting: "no nav", after: "no" },
    { before: "no", email: null, waiting: "no nav", after: "no" },
    { before: undefined, email: "ada@example.com", waiting: "no nav", after: "yes" },
    { before: "yes", email: "ada@example.com", waiting: "the nav", after: "yes" },
    { before: "yes", email: null, waiting: "the nav", after: "no" }
  ] as const)(
    "waits with $waiting for the server to say who this is, when the last visit noted $before",
    ({ after, before, email, waiting }) =>
      Effect.gen(function* () {
        const kept = browserThatKept(before)
        const said = yield* Deferred.make<Response>()
        const { layer } = open("/", { email, answers: { "/api/me": () => Deferred.await(said) } })
        yield* Effect.gen(function* () {
          const play = yield* openApp
          const frame = play.expect(nav)
          yield* waiting === "the nav" ? frame.toExist() : frame.toBeAbsent()
          yield* Deferred.succeed(said, Response.json({ email }))
          yield* email === null ? play.expect(nav).toBeAbsent() : play.expect(nav).toExist()
          expect(kept.get(SIGNED_IN_KEY)).toBe(after)
        }).pipe(Effect.provide(layer))
      })
  )

  it.effect("shows who is signed in, with their account's menu", () =>
    Effect.gen(function* () {
      const play = yield* openApp
      yield* play.expect(Locator.text("ada")).toExist()
      yield* play.click(button("Your account"))
      yield* play.click(HtmlLocator.role("menuitem", { name: "Settings" }))
      yield* play.expect(heading("Settings")).toExist()
      yield* play.expect(HtmlLocator.role("tab", { name: "Profile" })).toHaveAttributes({ "aria-selected": "true" })
    }).pipe(Effect.provide(open("/history").layer))
  )

  it.effect("sends a signed-out visitor to sign in, and back to the page they wanted", () =>
    Effect.gen(function* () {
      const play = yield* openApp
      // The API Worker serves the sign-in page, so the page's link leaves the app, and the shell's goes by way of it.
      yield* play
        .expect(inPage(link("Sign in")))
        .toHaveAttributes({ href: "/sign-in?return_to=%2Fcourses%2Flogic", rel: "external" })
      yield* play.expect(alert).toHaveText("Sign in to see this course.")
      yield* play.expect(nav).toBeAbsent()
    }).pipe(Effect.provide(open("/courses/logic", { email: null }).layer))
  )

  it.effect("says when a course isn't the learner's, with a way to the ones that are", () =>
    Effect.gen(function* () {
      const play = yield* openApp
      yield* play.expect(heading("Couldn't find this course")).toExist()
      yield* play.expect(link("Your courses")).toHaveAttributes({ href: "/" })
    }).pipe(Effect.provide(open("/courses/ethics").layer))
  )

  it.effect("opens a link to the session page from before it moved", () =>
    Effect.gen(function* () {
      const play = yield* openApp
      yield* play.expect(HtmlLocator.role("img", { name: /level 3 of 5/ })).toExist()
    }).pipe(Effect.provide(open("/session/geometry").layer))
  )

  it.effect("says a page doesn't exist, in the tab's title too, with a way back", () =>
    Effect.gen(function* () {
      const play = yield* openApp
      yield* play.expect(heading("Page not found")).toExist()
      expect(play.root.head().title).toBe("Page not found in Socratic tutor")
      yield* play.expect(link("Go to today's reviews")).toHaveAttributes({ href: "/" })
    }).pipe(Effect.provide(open("/nowhere").layer))
  )
})
