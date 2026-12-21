import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { button, heading, inPage, link, morning, open, openApp } from "./support/app.ts"
import { separatorsIn } from "./support/records.ts"

describe("Course", () => {
  it.effect("shows the course's skills, each linked to its page, with the way into a session", () => {
    const { layer } = open("/courses/logic")
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Logic")).toExist()
      yield* play.expect(link("Edit in Studio")).toHaveAttributes({ href: "/studio/logic" })
      yield* play.expect(inPage(link("Today"))).toHaveAttributes({ href: "/" })
      yield* play.expect(Locator.text("Next up: Validity.")).toExist()
      yield* play.expect(link("Truth tables")).toHaveAttributes({ href: "/courses/logic/skills/truth-tables" })
      // Validity needs truth tables used unaided first, so it isn't open yet.
      yield* play.expect(link("Validity")).toBeAbsent()
      expect(separatorsIn(play.root.text())).toEqual([])

      yield* play.click(button("Start a session"))
      yield* play.expect(Locator.text("Level 2 of 5")).toExist()
    }).pipe(Effect.provide(layer))
  })

  it.effect("draws the map as a list on request, and always on a phone", () => {
    const { layer } = open("/courses/logic")
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      const list = HtmlLocator.role("radio", { name: "List" })
      yield* play.expect(HtmlLocator.role("radio", { name: "Map" })).toHaveAttributes({ "aria-checked": "true" })
      yield* play.click(list)
      yield* play.expect(list).toHaveAttributes({ "aria-checked": "true" })
      yield* play.expect(link("Truth tables")).toHaveAttributes({ href: "/courses/logic/skills/truth-tables" })
    }).pipe(Effect.provide(layer))
  })

  it.effect("says when the course has no skills yet", () => {
    const empty = { courseId: "logic", title: "Logic", version: 1, skills: [], nextSkill: null, activeAgent: null }
    const { layer } = open("/courses/logic", { answers: { "/api/courses/logic": () => Response.json(empty) } })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("No skills yet")).toExist()
    }).pipe(Effect.provide(layer))
  })
})
