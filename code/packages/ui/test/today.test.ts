import { Native } from "@effect/ui-native"
import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { Level } from "@tutor/domain"
import { DateTime, Effect, Layer, Schema } from "effect"
import { Route, Router, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, Play, TestHost } from "effect/ui/testing"
import {
  courseRow,
  dayInside,
  firstCourse,
  reviewWords,
  shownReviews,
  startLabel,
  teachingKey,
  type TodayReview,
  type TodayReviews,
  type TodayScreenOptions
} from "../src/logic.ts"
import * as native from "../src/native.ts"
import * as web from "../src/web.ts"

/** An iPhone, with a router for the links to find. */
const onPhone = Effect.provide(
  Layer.mergeAll(
    TestHost.layer(),
    TestDevice.layer("ios"),
    Router.memory({ routes: Route.union({ Any: Route.make("/*") }) })
  )
)

// Half past one on Saturday morning in Athens, which is still Friday in UTC.
const now = DateTime.makeZonedUnsafe("2026-12-18T23:30:00Z", { timeZone: "Europe/Athens" })
const from = (parts: Partial<DateTime.DateTime.PartsForMath>) => DateTime.add(now, parts)

const review = (key: string, hours: number): TodayReview => ({
  key,
  skill: `Skill ${key}`,
  course: "Plato's Meno",
  level: Level.make(2),
  at: from({ hours })
})
const reviews = (o: Partial<TodayReviews>): TodayReviews => ({ due: 0, overdue: 0, oldest: [], next: null, ...o })
const course = (key: string, nextSkill: string | null = "Recollection") => ({
  key,
  title: `Course ${key}`,
  href: `/courses/${key}`,
  nextSkill
})

const Sent = UiSchema.TaggedEnum({ Started: {}, Connect: {} })
type Sent = typeof Sent.Type
const today = (o: Partial<TodayScreenOptions<Sent>>): TodayScreenOptions<Sent> => ({
  now,
  teaching: [],
  reviews: reviews({}),
  courses: [],
  agent: "claude_code",
  onStart: Sent.Started(),
  onConnect: Sent.Connect(),
  ...o
})

describe("the day of the next review", () => {
  it("goes by the learner's own midnight, not UTC's", () => {
    // 23:00 in Athens is still today there; half past midnight is tomorrow.
    expect(dayInside(DateTime.makeUnsafe("2026-12-19T21:00:00Z"), now)).toBe("later today")
    expect(dayInside(DateTime.makeUnsafe("2026-12-19T22:30:00Z"), now)).toBe("tomorrow")
    expect(dayInside(from({ days: 3 }), now)).toBe("on Tuesday")
    expect(dayInside(from({ days: 24 }), now)).toBe("on 12 January 2027")
  })

  it("says now for a time already here or gone, never later today", () => {
    expect([dayInside(now, now), dayInside(from({ minutes: -5 }), now), dayInside(from({ days: -2 }), now)]).toEqual([
      "now",
      "now",
      "now"
    ])
  })
})

describe("what Today says first", () => {
  it("counts what's due and what's overdue", () => {
    const said = (due: number, overdue: number) => reviewWords(reviews({ due, overdue }), now).title
    expect([said(1, 0), said(1, 1), said(3, 1), said(4, 4), said(2, 0)]).toEqual([
      "1 review is due",
      "1 review is overdue",
      "3 reviews are due, 1 of them overdue",
      "4 reviews are overdue",
      "2 reviews are due"
    ])
  })

  it("says when the next one is, or that none is planned yet", () => {
    expect(reviewWords(reviews({}), now)).toEqual({
      title: "Nothing to review yet",
      body: "Reviews are planned as you learn."
    })
    expect(reviewWords(reviews({ next: from({ hours: 30 }) }), now)).toEqual({
      title: "Nothing is due",
      body: "Your next review is tomorrow."
    })
    expect(reviewWords(reviews({ next: from({ minutes: -1 }) }), now).body).toBe("Your next review is now.")
  })

  it("shows the oldest three", () => {
    const oldest = ["a", "b", "c", "d"].map((key, i) => review(key, -i))
    expect(shownReviews(reviews({ due: 4, oldest })).map(({ key }) => key)).toEqual(["a", "b", "c"])
  })

  it("names the main button for what it does", () => {
    const label = (o: Partial<TodayScreenOptions<Sent>>) => startLabel(today(o))
    expect(label({ reviews: reviews({ due: 2 }), courses: [course("a"), course("b")] })).toBe("Start review")
    expect(label({ courses: [course("a")] })).toBe("Start learning")
    expect(label({ reviews: reviews({ next: from({ days: 2 }) }), courses: [course("a")] })).toBe("Resume")
    expect(label({ reviews: reviews({ next: from({ days: 2 }) }), courses: [course("a"), course("b")] })).toBe(
      "Resume Course a"
    )
  })

  it("gives each course its next skill", () => {
    expect([courseRow(course("a")), courseRow(course("b", null))]).toEqual([
      { key: "a", title: "Course a", href: "/courses/a", detail: "Next: Recollection" },
      { key: "b", title: "Course b", href: "/courses/b", detail: "Every skill is taught" }
    ])
  })

  it("gives each agent teaching a key of its own", () => {
    const teaching = { agent: "claude_code", course: "Meno", href: "/s/1" } as const
    expect(new Set([teachingKey(teaching, 0), teachingKey(teaching, 1)]).size).toBe(2)
  })
})

describe("the first course", () => {
  it("offers to connect an agent only once it's known there is none", () => {
    expect(firstCourse(today({ agent: null }))).toMatchObject({
      level: 2,
      action: { label: "Connect an agent", emphasis: "primary", onPress: Sent.Connect() }
    })
    expect(firstCourse(today({ agent: "claude_code" })).body).toBe(
      "Tell Claude Code what you want to learn. The course shows here once it's made."
    )
    expect(firstCourse(today({ agent: "hosted" })).body).toContain("Tell the hosted tutor")
  })

  it("claims no agent while nobody knows yet", () => {
    const unknown = firstCourse(today({ agent: undefined }))
    expect(unknown.action).toBeUndefined()
    expect(unknown.body).not.toMatch(/Tell|Connect/)
  })
})

describe("TodayScreen on the web", () => {
  const show = (o: Partial<TodayScreenOptions<Sent>>) =>
    HtmlPlay.make(
      Html.component({ name: "Page", model: Schema.Array(Sent), message: Sent }).make({
        init: () => [],
        update: ($, message) => [...$.model, message],
        view: (h) => h.main.children(web.TodayScreen(h, today(o)))
      }),
      {}
    )

  it.effect("names the reviews' region, and draws no empty list when none is due", () =>
    Effect.gen(function* () {
      const play = yield* show({ courses: [course("a")], reviews: reviews({ next: from({ days: 2 }) }) })
      yield* play.expect(HtmlLocator.role("region", { name: "Due reviews" })).toExist()
      yield* play.expect(HtmlLocator.role("list", { name: "The oldest reviews due" })).toHaveCount(0)
      yield* play.click(HtmlLocator.role("button", { name: "Resume" }))
      expect(play.root.model()).toEqual([Sent.Started()])
      // Due, but none of them sent along yet.
      const unsent = yield* show({ courses: [course("a")], reviews: reviews({ due: 2, oldest: [] }) })
      yield* unsent.expect(Locator.tag("ul")).toHaveCount(1)
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
  )

  it.effect("lists the oldest due, and heads the first course one level under the page", () =>
    Effect.gen(function* () {
      const due = yield* show({
        courses: [course("a")],
        reviews: reviews({ due: 2, oldest: [review("a", -30), review("b", -1)] })
      })
      yield* due.expect(HtmlLocator.role("list", { name: "The oldest reviews due" })).toExist()
      yield* due.expect(Locator.text("Overdue")).toExist()
      const empty = yield* show({ agent: null })
      yield* empty.expect(HtmlLocator.role("heading", { name: "Start your first course", level: 2 })).toExist()
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
  )
})

describe("TodayScreen on iOS", () => {
  const named = (name: string) =>
    Locator.make(`view named ${name}`, (root) =>
      Locator.elements(root).filter((node) => node.props?.["accessibilityLabel"] === name)
    )

  it.effect("draws no empty list, and names the agents' Watch links by their course", () =>
    Effect.gen(function* () {
      const play = yield* Play.make(
        Native.component({ name: "Page", model: Schema.Array(Sent), message: Sent }).make({
          init: () => [],
          update: ($, message) => [...$.model, message],
          view: (h) =>
            h.view.children(
              native.TodayScreen(
                h,
                today({
                  courses: [course("a")],
                  reviews: reviews({ next: from({ days: 2 }) }),
                  teaching: [{ agent: "claude_code", course: "Plato's Meno", href: "/s/1" }]
                })
              )
            )
        }),
        {}
      )
      yield* play.expect(named("Watch Plato's Meno")).toExist()
      yield* play.expect(named("The oldest reviews due")).toHaveCount(0)
      yield* play.expect(named("Due reviews")).toExist()
    }).pipe(Effect.scoped, onPhone)
  )
})
