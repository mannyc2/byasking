import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { refused } from "./support/api.ts"
import { heading, inPage, link, morning, open, openApp } from "./support/app.ts"
import { exported, separatorsIn } from "./support/records.ts"

const visit = (url: string, answers: Record<string, () => Response> = {}) =>
  open(url, { answers: { "/api/export": () => Response.json(exported), ...answers } })

const text = (words: string) => Locator.text(words, { exact: false })

const courseFilter = HtmlLocator.role("combobox", { name: "Course" })
/** A grade in the list, and not the same word in the filter's menu. */
const inHistory = (grade: string) =>
  Locator.inside(HtmlLocator.role("list", { name: "Skills checked in Logic" }), Locator.text(grade))

describe("History", () => {
  it.effect("lists the sessions a day at a time with how each skill went, leaving out the page's own", () => {
    const { api, layer } = visit("/history")
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("History")).toExist()
      yield* play.expect(heading("Yesterday")).toExist()
      yield* play.expect(text("Claude Code taught for 25 minutes")).toExist()
      yield* play.expect(text("Cursor taught for 10 minutes")).toExist()
      // The page opened a session to ask for a level. It taught nothing, so it isn't here.
      yield* play.expect(text("The web tutor taught")).toBeAbsent()
      yield* play.expect(inPage(link("Truth tables"))).toHaveAttributes({ href: "/courses/logic/skills/truth-tables" })
      yield* play.expect(inHistory("Correct")).toExist()
      yield* play.expect(inHistory("Wrong")).toExist()
      expect(api.count("/api/export")).toBe(1)
      expect(separatorsIn(play.root.text())).toEqual([])
    }).pipe(Effect.provide(layer))
  })

  it.effect("filters by course, and keeps the filter in the address", () => {
    const { layer } = visit("/history")
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(text("Claude Code taught")).toExist()
      yield* play.fire(courseFilter, "change", { value: "geometry" })
      yield* play.expect(text("Cursor taught")).toExist()
      yield* play.expect(text("Claude Code taught")).toBeAbsent()
      yield* play.expect(courseFilter).toHaveValue("geometry")
    }).pipe(Effect.provide(layer))
  })

  it.effect("opens with the filters a link gives, showing only the skills that match, and clears them", () => {
    const { layer } = visit("/history?kind=wrong")
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(inPage(link("Validity"))).toExist()
      yield* play.expect(inPage(link("Truth tables"))).toBeAbsent()
      yield* play.expect(text("Cursor taught")).toBeAbsent()
      yield* play.click(HtmlLocator.role("button", { name: "Clear filters" }))
      yield* play.expect(inPage(link("Truth tables"))).toExist()
      yield* play.expect(text("Cursor taught")).toExist()
    }).pipe(Effect.provide(layer))
  })

  it.effect("says when the history can't be read", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Couldn't load your history")).toExist()
    }).pipe(Effect.provide(visit("/history", { "/api/export": () => refused(500) }).layer))
  )
})
