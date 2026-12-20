import { describe, expect, it } from "@effect/vitest"
import { DateTime, Effect } from "effect"
import { Locator } from "effect/ui/testing"
import { IosRoute } from "../src/routes.ts"
import { button, goTo, openApp, role } from "./support/phone.ts"
import {
  adasPhone,
  atMorning,
  check,
  exported,
  felt,
  press,
  record,
  refreshControl,
  refused,
  separatorsIn,
  text,
  topOf,
  uuid
} from "./support/records.ts"

const history = (search: Partial<{ readonly kind: "all" | "sessions" | "correct" | "partial" | "wrong" }> = {}) =>
  IosRoute.History({ search: { kind: "all", ...search } })

/** The course filter, which iOS draws as its own segmented control. */
const courseFilter = Locator.make("the course filter", (root) =>
  Locator.elements(root).filter((node) => node.tag === "segmented" && node.props?.["accessibilityLabel"] === "Course")
)

/** One session of Logic yesterday, with `count` checks of truth tables a minute apart. */
const manyChecks = (count: number) => ({
  events: [
    exported.events[0],
    record(3, "2026-12-18T09:00:00.000Z", "claude_code", { _tag: "SessionStarted", session: "s1", courseId: "logic" }),
    ...Array.from({ length: count }, (_, i) =>
      record(
        10 + i,
        DateTime.formatIso(DateTime.makeUnsafe(Date.UTC(2026, 11, 18, 9, 1 + i))),
        "claude_code",
        check(uuid(1000 + i), "s1", "logic", "truth-tables", "correct")
      )
    )
  ],
  nextAfterSeq: null
})

describe("HistoryScreen", () => {
  it.effect("lists the sessions and checks a day at a time, leaving out sessions that taught nothing", () => {
    const { api, layer } = adasPhone()
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(history())
      yield* play.expect(text("Claude Code taught 2 skills in 25 minutes")).toExist()
      yield* play.expect(text("Cursor taught 1 skill in 10 minutes")).toExist()
      // A session opened to ask for a level taught nothing, so it isn't here.
      yield* play.expect(text("The web tutor taught")).toBeAbsent()
      yield* play.expect(role("region", "Yesterday")).toExist()
      yield* play.expect(text("A review question at level 2")).toExist()
      expect(api.count("/api/export")).toBe(1)
      expect(separatorsIn(play.root.text())).toEqual([])
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("filters by course from the sheet, and keeps the filter in the route", () => {
    const { layer } = adasPhone()
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(history())
      yield* press(button("Filters"))(play)
      // All courses, Logic, Geometry.
      yield* play.fire(courseFilter, "change", { index: 2 })
      yield* play.expect(text("Cursor taught 1 skill")).toExist()
      yield* play.expect(text("Claude Code taught")).toBeAbsent()
      const top = topOf(play)
      expect(top?._tag === "History" ? top.search : undefined).toEqual({ course: "geometry", kind: "all" })
      expect(yield* felt).toContain("select")
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("opens with the filters a link gives, and clears them", () => {
    const { layer } = adasPhone()
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(history({ kind: "sessions" }))
      yield* play.expect(text("Claude Code taught 2 skills")).toExist()
      yield* play.expect(text("A review question at level 2")).toBeAbsent()
      yield* press(button("Clear filters"))(play)
      yield* play.expect(text("A review question at level 2")).toExist()
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("shows fifty at a time, with more on request", () => {
    const { layer } = adasPhone({ "/api/export": () => Response.json(manyChecks(60)) })
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(history({ kind: "correct" }))
      yield* play.expect(button("Show 10 more")).toExist()
      expect(play.root.all(text("A review question at level 2"))).toHaveLength(50)
      yield* press(button("Show 10 more"))(play)
      expect(play.root.all(text("A review question at level 2"))).toHaveLength(60)
      yield* play.expect(button("Show 10 more")).toBeAbsent()
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("opens a check's skill to change its grade", () => {
    const { layer } = adasPhone()
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(history({ kind: "correct" }))
      yield* press(button('Actions for the check "A review question at level 2"'))(play)
      yield* press(button("Change this grade"))(play)
      const top = topOf(play)
      expect(top?._tag === "Skill" ? top.params : undefined).toEqual({ courseId: "logic", skillId: "truth-tables" })
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("reads the history again on a pull", () => {
    const { api, layer } = adasPhone()
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(history())
      yield* play.expect(text("Claude Code taught")).toExist()
      yield* play.fire(refreshControl, "refresh")
      yield* play.expect(text("Claude Code taught")).toExist()
      expect(api.count("/api/export")).toBe(2)
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("says when the history can't be read", () => {
    const { layer } = adasPhone({ "/api/export": () => refused(500) })
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(history())
      yield* play.expect(text("Couldn't load your history")).toExist()
    }).pipe(Effect.scoped, Effect.provide(layer))
  })
})
