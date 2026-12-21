import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { CourseId } from "@tutor/domain"
import { AppRoute } from "../src/routes.ts"
import { BOOKMARK_HEADER } from "../src/services/Bookmark.ts"
import { BOOKMARK, button, goTo, heading, inPage, link, morning, open, openApp } from "./support/app.ts"

const alert = HtmlLocator.role("alert")
const nav = HtmlLocator.role("navigation", { name: "Main" })
const inNav = (name: string) => Locator.inside(nav, link(name))
const tab = (name: string) => HtmlLocator.role("tab", { name })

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
      expect(api.requests.at(-1)).toMatchObject({
        path: "/api/courses/geometry",
        headers: { [BOOKMARK_HEADER]: BOOKMARK }
      })
    }).pipe(Effect.provide(layer))
  })

  it.effect("opens the session of the course with the oldest review due, not the first course", () => {
    const { layer, sockets } = open("/")
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.click(button("Start review"))
      yield* play.expect(heading("Geometry")).toExist()
      // Only the session's page says who is teaching, and only it dials a socket.
      yield* play.expect(Locator.text("Cursor is teaching this course.")).toExist()
      yield* play.expect(Locator.text("Live")).toExist()
      expect(sockets.map(({ url }) => url)).toEqual(["wss://tutor.test/api/live?course=geometry"])
      // A session has the whole window: no nav.
      yield* play.expect(nav).toBeAbsent()
    }).pipe(Effect.provide(layer))
  })

  it.effect("marks the page that's open in the nav, counts what's due, and can skip to the page", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(inNav("Settings")).toHaveAttributes({ href: "/settings", "aria-current": "page" })
      yield* play.expect(inNav("Courses")).toHaveAttributes({ href: "/courses" })
      yield* play.expect(inNav("Studio")).toHaveAttributes({ href: "/studio" })
      yield* play.expect(inNav("History")).toHaveAttributes({ href: "/history" })
      // The count is drawn as a number, and said with what it counts.
      yield* play.expect(inNav("Today, 2 due")).toHaveAttributes({ href: "/" })
      yield* play.expect(link("Skip to the page")).toHaveAttributes({ href: "#main" })
      yield* play.expect(HtmlLocator.role("main")).toHaveAttributes({ id: "main", tabindex: "-1" })
      yield* goTo(AppRoute.Course({ params: { courseId: CourseId.make("logic") } }))
      yield* play.expect(inNav("Courses")).toHaveAttributes({ "aria-current": "page" })
      yield* goTo(AppRoute.Today())
      yield* play.expect(inNav("Today, 2 due")).toHaveAttributes({ "aria-current": "page" })
    }).pipe(Effect.provide(open("/settings").layer))
  )

  it.effect("opens the studio, and a course in it, from its own chunk, marked in the nav", () =>
    Effect.gen(function* () {
      const play = yield* openApp
      yield* play.expect(heading("Course studio")).toExist()
      yield* play.expect(inNav("Studio")).toHaveAttributes({ "aria-current": "page" })
      expect(play.root.head().title).toBe("Studio in Socratic tutor")
      yield* goTo(AppRoute.StudioCourse({ params: { courseId: CourseId.make("logic") } }))
      // The real studio, on the course: its title, and a tab for each part of making it.
      yield* play.expect(heading("Logic")).toExist()
      yield* play.expect(heading("Course studio")).toBeAbsent()
      yield* play.expect(tab("Skill map")).toHaveAttributes({ "aria-selected": "true" })
      yield* play.expect(tab("Texts")).toHaveAttributes({ "aria-selected": "false" })
      yield* play.expect(tab("Publish")).toHaveAttributes({ "aria-selected": "false" })
      expect(play.root.head().title).toBe("Studio: Logic in Socratic tutor")
      yield* play.expect(inNav("Studio")).toHaveAttributes({ "aria-current": "page" })
      yield* play.expect(inNav("Courses")).toHaveAttributes({ href: "/courses", "aria-current": false })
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
      yield* play.expect(Locator.text("Level 3 of 5")).toExist()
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
