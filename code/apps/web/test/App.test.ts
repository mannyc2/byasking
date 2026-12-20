import { describe, expect, it } from "@effect/vitest"
import { DateTime, Effect, Layer } from "effect"
import { TestClock } from "effect/testing"
import * as Socket from "effect/socket/Socket"
import { Router } from "effect/ui"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { CourseId } from "@tutor/domain"
import { App } from "../src/App.ts"
import { AppRoute } from "../src/routes.ts"
import { Bookmark, BOOKMARK_HEADER, layerBookmarkedHttp } from "../src/services/Bookmark.ts"
import { answersFor, fakeApi } from "./support/api.ts"

/** What main.ts provides, with a Router in memory and a fake API behind the app's own HttpClient. */
const open = (url: string, email: string | null = "ada@example.com", agents?: ReadonlyArray<string>) => {
  const api = fakeApi((requested) => {
    const answer = answersFor(email, agents)(requested)
    answer.headers.set(BOOKMARK_HEADER, "0001")
    return answer
  })
  const layer = Layer.mergeAll(
    Router.memory({ routes: AppRoute, url }),
    layerBookmarkedHttp.pipe(
      Layer.provide([api.layer, Bookmark.layer(() => ({ getItem: () => null, setItem: () => {} }))])
    ),
    Socket.layerWebSocketConstructorGlobal,
    DateTime.layerCurrentZoneNamed("Europe/Athens")
  ).pipe(Layer.provideMerge(TestHost.layer()))
  return { api, layer }
}
const button = (name: string) => HtmlLocator.role("button", { name })
/** An hour after the fake API's review came due, the same day in Athens. */
const morning = Date.UTC(2026, 11, 19, 9)
const heading = (name: string) => HtmlLocator.role("heading", { name })

describe("App", () => {
  it.effect("opens on today's reviews, and moves to a course", () => {
    const { api, layer } = open("/")
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* HtmlPlay.make(App, Router.props(AppRoute))
      yield* play.expect(heading("Today")).toExist()
      yield* play.expect(heading("1 review is due")).toExist()
      expect(play.root.head().title).toBe("Today in Socratic tutor")

      yield* play.expect(HtmlLocator.role("link", { name: "Logic" })).toHaveAttributes({ href: "/courses/logic" })
      yield* (yield* Router.Router).push(AppRoute.Course({ params: { courseId: CourseId.make("logic") } }))
      yield* play.expect(heading("Logic")).toExist()
      yield* play.expect(Locator.text("Level 2 of 5")).toExist()
      expect(play.root.head().title).toBe("Logic in Socratic tutor")
      // The pages share one client, so the second page's read carries the first one's bookmark.
      expect(api.requests.at(-1)).toMatchObject({ path: "/api/courses/logic", headers: { [BOOKMARK_HEADER]: "0001" } })
    }).pipe(Effect.provide(layer))
  })

  it.effect("opens the session of the course with the oldest review due", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* HtmlPlay.make(App, Router.props(AppRoute))
      yield* play.click(button("Start review"))
      yield* play.expect(heading("Logic")).toExist()
    }).pipe(Effect.provide(open("/").layer))
  )

  it.effect("shows how to connect an agent before a review that needs one, and notices when it has come", () => {
    const agents: Array<string> = []
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* HtmlPlay.make(App, Router.props(AppRoute))
      yield* play.click(button("Start review"))
      yield* play.expect(HtmlLocator.role("dialog", { name: "Connect an agent" })).toExist()
      yield* play.expect(Locator.text("claude mcp add --transport http tutor https://tutor.test/mcp")).toExist()
      agents.push("claude_code")
      yield* TestClock.adjust("10 seconds")
      yield* play.expect(HtmlLocator.role("dialog", { name: "Claude Code is connected" })).toExist()
      yield* play.click(button("Open the session"))
      yield* play.expect(heading("Logic")).toExist()
    }).pipe(Effect.provide(open("/", "ada@example.com", agents).layer))
  })

  it.effect("sends a signed-out visitor to sign in, and back to the page they wanted", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(App, Router.props(AppRoute))
      // The API Worker serves the sign-in page, so the click has to leave the app.
      yield* play
        .expect(HtmlLocator.role("link", { name: "Sign in" }))
        .toHaveAttributes({ href: "/sign-in?return_to=%2Fcourses%2Flogic", rel: "external" })
    }).pipe(Effect.provide(open("/courses/logic", null).layer))
  )

  it.effect("says when a course isn't the learner's", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(App, Router.props(AppRoute))
      yield* play.expect(HtmlLocator.role("alert")).toHaveText("This course isn't in your account.")
    }).pipe(Effect.provide(open("/courses/ethics").layer))
  )

  it.effect("shows who is signed in under Settings", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(App, Router.props(AppRoute))
      yield* play.expect(heading("Settings")).toExist()
      yield* play.expect(Locator.text("ada@example.com")).toExist()
    }).pipe(Effect.provide(open("/settings").layer))
  )

  it.effect("says a page doesn't exist, with a way back", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(App, Router.props(AppRoute))
      yield* play.expect(heading("Page not found")).toExist()
      yield* play.expect(HtmlLocator.role("link", { name: "Go to today's reviews" })).toHaveAttributes({ href: "/" })
    }).pipe(Effect.provide(open("/nowhere").layer))
  )
})
