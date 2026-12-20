import { describe, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { CourseView } from "@tutor/core/views"
import { CourseId } from "@tutor/domain"
import { SessionPageNoDeps } from "../src/pages/Session.ts"
import { ApiFailed } from "../src/services/apiClient.ts"
import { logic } from "./support/api.ts"

const props = { courseId: CourseId.make("logic") }
const course = Schema.decodeSync(Schema.toCodecJson(CourseView))(logic)

describe("SessionPage", () => {
  it.effect("shows who is teaching and each skill's level while the session goes on", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SessionPageNoDeps, props)
      s.loaded("live", { course: { ...course, activeAgent: "claude_code" }, connected: true })
        .expect(HtmlLocator.role("heading", { name: "Logic" }))
        .toExist()
        .expect(Locator.text("Claude Code is teaching this course."))
        .toExist()
        .expect(Locator.text("Live"))
        .toExist()
        .expect(Locator.text("Level 2 of 5"))
        .toExist()
        .expect(Locator.text("Takes truth for validity"))
        .toExist()
    })
  )

  it.effect("drops the live dot when no agent is teaching", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SessionPageNoDeps, props)
      s.loaded("live", { course, connected: true })
        .expect(Locator.text("No session right now. Ask your agent to teach this course, and it shows here."))
        .toExist()
        .expect(Locator.text("Live"))
        .toBeAbsent()
    })
  )

  it.effect("shows the course and who is teaching while the socket connects", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SessionPageNoDeps, props)
      s.loaded("live", { course: { ...course, activeAgent: "cursor" }, connected: false })
        .expect(Locator.text("Connecting"))
        .toExist()
        .expect(Locator.text("Level 2 of 5"))
        .toExist()
        .expect(Locator.text("Cursor is teaching this course."))
        .toExist()
    })
  )

  it.effect("says it's connecting again after a drop, even with nobody teaching", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SessionPageNoDeps, props)
      s.loaded("live", { course, connected: true })
        .expect(Locator.text("Connecting"))
        .toBeAbsent()
        .loaded("live", { course, connected: false })
        .expect(Locator.text("Connecting"))
        .toExist()
        .expect(Locator.text("Level 2 of 5"))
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
