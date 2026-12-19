import { describe, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { CourseId } from "@tutor/domain"
import { SessionPageNoDeps } from "../src/pages/Session.ts"
import { ApiFailed } from "../src/services/apiClient.ts"
import { CourseView } from "../src/v3Bridge.ts"
import { logic } from "./support/api.ts"

const props = { courseId: CourseId.make("logic") }
const course = Schema.decodeUnknownSync(Schema.toCodecJson(CourseView))(logic)

describe("SessionPage", () => {
  it.effect("shows who is teaching and each skill's level while the session goes on", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(SessionPageNoDeps, props)
      s.loaded("live", { course, connected: true, session: { agent: "Claude Code", ended: false } })
        .expect(HtmlLocator.role("heading", { name: "Logic" })).toExist()
        .expect(Locator.text("Claude Code is teaching this course.")).toExist()
        .expect(Locator.text("Live")).toExist()
        .expect(Locator.text("Level 2 of 5")).toExist()
        .expect(Locator.text("Takes a true conclusion for a valid argument")).toExist()
    }))

  it.effect("drops the live dot once the session has ended, and before there is one", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(SessionPageNoDeps, props)
      s.loaded("live", { course, connected: true, session: { agent: "Claude Code", ended: true } })
        .expect(Locator.text("This session has ended.")).toExist()
        .expect(Locator.text("Live")).toBeAbsent()
        .loaded("live", { course, connected: true, session: null })
        .expect(Locator.text("No session yet. When your agent starts one for this course, it shows here.")).toExist()
    }))

  it.effect("shows the course while the socket connects, without claiming there is no session", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(SessionPageNoDeps, props)
      s.loaded("live", { course, connected: false, session: null })
        .expect(Locator.text("Connecting")).toExist()
        .expect(Locator.text("Level 2 of 5")).toExist()
        .expect(HtmlLocator.role("status")).toBeAbsent()
    }))

  it.effect("explains why it can't show the session", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(SessionPageNoDeps, props)
      s.loadFailed("live", new ApiFailed({ status: 0 }))
        .expect(HtmlLocator.role("alert")).toHaveText("The tutor couldn't be reached. Try again in a minute.")
    }))
})
