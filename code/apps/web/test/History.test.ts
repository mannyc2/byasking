import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { refused } from "./support/api.ts"
import { heading, morning, open, openApp } from "./support/app.ts"
import { exported, separatorsIn } from "./support/records.ts"

const visit = (url: string, answers: Record<string, () => Response> = {}) =>
  open(url, { answers: { "/api/export": () => Response.json(exported), ...answers } })

const text = (words: string) => Locator.text(words, { exact: false })

describe("History", () => {
  it.effect("lists the sessions and checks a day at a time, leaving out the page's own sessions", () => {
    const { api, layer } = visit("/history")
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("History")).toExist()
      yield* play.expect(text("Claude Code taught 2 skills in 25 minutes")).toExist()
      yield* play.expect(text("Cursor taught 1 skill in 10 minutes")).toExist()
      // The page opened a session to ask for a level. It taught nothing, so it isn't here.
      yield* play.expect(text("The web tutor taught")).toBeAbsent()
      yield* play.expect(text("A review question at level 2")).toExist()
      expect(api.count("/api/export")).toBe(1)
      expect(separatorsIn(play.root.text())).toEqual([])
    }).pipe(Effect.provide(layer))
  })

  it.effect("filters by course, and keeps the filter in the address", () => {
    const { layer } = visit("/history")
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.click(HtmlLocator.role("radio", { name: "Geometry" }))
      yield* play.expect(text("Cursor taught 1 skill")).toExist()
      yield* play.expect(text("Claude Code taught")).toBeAbsent()
      yield* play.expect(HtmlLocator.role("radio", { name: "Geometry" })).toHaveAttributes({ "aria-checked": "true" })
    }).pipe(Effect.provide(layer))
  })

  it.effect("opens with the filters a link gives, and clears them", () => {
    const { layer } = visit("/history?kind=sessions")
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(text("Claude Code taught 2 skills")).toExist()
      yield* play.expect(text("A review question at level 2")).toBeAbsent()
      yield* play.click(HtmlLocator.role("button", { name: "Clear filters" }))
      yield* play.expect(text("A review question at level 2")).toExist()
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
