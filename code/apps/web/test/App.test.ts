import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { CourseId } from "@tutor/domain"
import { AppRoute } from "../src/routes.ts"
import { BOOKMARK_HEADER } from "../src/services/Bookmark.ts"
import { BOOKMARK, button, goTo, heading, link, morning, open, openApp } from "./support/app.ts"

const alert = HtmlLocator.role("alert")

describe("App", () => {
  it.effect("opens on today's reviews, and moves to the course that was asked for", () => {
    const { api, layer } = open("/")
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Today")).toExist()
      yield* play.expect(heading("2 reviews are due")).toExist()
      expect(play.root.head().title).toBe("Today in Socratic tutor")

      yield* play.expect(link("Logic")).toHaveAttributes({ href: "/courses/logic" })
      yield* play.expect(link("Geometry")).toHaveAttributes({ href: "/courses/geometry" })
      yield* goTo(AppRoute.Course({ params: { courseId: CourseId.make("geometry") } }))
      yield* play.expect(heading("Geometry")).toExist()
      // Geometry's own skill, and the link only a course's page has.
      yield* play.expect(Locator.text("Level 3 of 5")).toExist()
      yield* play.expect(Locator.text("Truth tables")).toBeAbsent()
      yield* play.expect(link("Follow the session")).toHaveAttributes({ href: "/session/geometry" })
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
    }).pipe(Effect.provide(layer))
  })

  it.effect("marks the page that's open in the site's navigation, and can skip to the content", () =>
    Effect.gen(function* () {
      const play = yield* openApp
      const nav = HtmlLocator.role("navigation", { name: "Primary" })
      const inNav = (name: string) => Locator.inside(nav, link(name))
      yield* play.expect(inNav("Settings")).toHaveAttributes({ "aria-current": "page" })
      yield* play.expect(inNav("Socratic tutor")).toHaveAttributes({ href: "/" })
      yield* play.expect(link("Skip to main content")).toHaveAttributes({ href: "#main", rel: "external" })
      yield* play.expect(HtmlLocator.role("main")).toHaveAttributes({ id: "main", tabindex: "-1" })
      yield* goTo(AppRoute.Today())
      yield* play.expect(inNav("Socratic tutor")).toHaveAttributes({ "aria-current": "page" })
    }).pipe(Effect.provide(open("/settings").layer))
  )

  it.effect("sends a signed-out visitor to sign in, and back to the page they wanted", () =>
    Effect.gen(function* () {
      const play = yield* openApp
      // The API Worker serves the sign-in page, so the click has to leave the app.
      yield* play
        .expect(link("Sign in"))
        .toHaveAttributes({ href: "/sign-in?return_to=%2Fcourses%2Flogic", rel: "external" })
      yield* play.expect(alert).toHaveText("Sign in to see this course.")
    }).pipe(Effect.provide(open("/courses/logic", { email: null }).layer))
  )

  it.effect("says when a course isn't the learner's, with a way to the ones that are", () =>
    Effect.gen(function* () {
      const play = yield* openApp
      yield* play.expect(heading("Couldn't find this course")).toExist()
      yield* play.expect(link("Your courses")).toHaveAttributes({ href: "/" })
    }).pipe(Effect.provide(open("/courses/ethics").layer))
  )

  it.effect("shows who is signed in under Settings", () =>
    Effect.gen(function* () {
      const play = yield* openApp
      yield* play.expect(heading("Settings")).toExist()
      yield* play.expect(Locator.text("ada@example.com")).toExist()
    }).pipe(Effect.provide(open("/settings").layer))
  )

  it.effect("blames the account and not a course when Settings can't load", () =>
    Effect.gen(function* () {
      const play = yield* openApp
      yield* play.expect(heading("Couldn't load your account")).toExist()
      expect(play.root.text()).not.toContain("course")
    }).pipe(
      Effect.provide(open("/settings", { answers: { "/api/me": () => new Response(null, { status: 503 }) } }).layer)
    )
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
