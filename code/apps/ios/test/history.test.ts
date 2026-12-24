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

const history = (search: Partial<{ readonly kind: "all" | "correct" | "partial" | "wrong" }> = {}) =>
  IosRoute.History({ search: { kind: "all", ...search } })

/** The course filter, which iOS draws as its own segmented control. */
const courseFilter = Locator.make("the course filter", (root) =>
  Locator.elements(root).filter((node) => node.tag === "segmented" && node.props?.["accessibilityLabel"] === "Course")
)

/** A skill's row, which is a link with its words inside. */
const skillRow = (name: string) =>
  Locator.make(`the row of ${name}`, (root) =>
    Locator.elements(root).filter(
      (node) =>
        (node.props?.["role"] ?? node.props?.["accessibilityRole"]) === "link" && Locator.textOf(node).startsWith(name)
    )
  )

/** This many sessions of Logic yesterday, a minute apart, each with one check of truth tables. */
const manySessions = (count: number) => ({
  events: [
    exported.events[0],
    ...Array.from({ length: count }, (_, i) => {
      const at = DateTime.formatIso(DateTime.makeUnsafe(Date.UTC(2026, 11, 18, 9, 1 + i)))
      const session = `s${i}`
      return [
        record(10 + 2 * i, at, "claude_code", { _tag: "SessionStarted", session, courseId: "logic" }),
        record(11 + 2 * i, at, "claude_code", check(uuid(1000 + i), session, "logic", "truth-tables", "correct"))
      ]
    }).flat()
  ],
  nextAfterSeq: null
})

describe("HistoryScreen", () => {
  it.effect("lists the sessions a day at a time with how each skill went, leaving out the page's own", () => {
    const { api, layer } = adasPhone()
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(history())
      yield* play.expect(text("Claude Code taught for 25 minutes")).toExist()
      yield* play.expect(text("Cursor taught for 10 minutes")).toExist()
      // A session opened to ask for a level taught nothing, so it isn't here.
      yield* play.expect(text("The web tutor taught")).toBeAbsent()
      yield* play.expect(role("region", "Yesterday")).toExist()
      yield* play.expect(text("Truth tables")).toExist()
      yield* play.expect(text("Correct")).toExist()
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
      yield* play.expect(text("Cursor taught")).toExist()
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
      yield* goTo(history({ kind: "wrong" }))
      yield* play.expect(text("Validity")).toExist()
      yield* play.expect(text("Truth tables")).toBeAbsent()
      yield* press(button("Clear filters"))(play)
      yield* play.expect(text("Truth tables")).toExist()
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("shows twenty at a time, with more on request", () => {
    const { layer } = adasPhone({ "/api/export": () => Response.json(manySessions(30)) })
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(history({ kind: "correct" }))
      yield* play.expect(button("Show 10 more")).toExist()
      expect(play.root.all(text("Claude Code taught"))).toHaveLength(20)
      yield* press(button("Show 10 more"))(play)
      expect(play.root.all(text("Claude Code taught"))).toHaveLength(30)
      yield* play.expect(button("Show 10 more")).toBeAbsent()
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("makes each skill a link, since its page is where a grade is changed", () => {
    const { layer } = adasPhone()
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(history({ kind: "correct" }))
      yield* play.expect(skillRow("Truth tables")).toExist()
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
