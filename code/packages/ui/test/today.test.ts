import { describe, expect, it } from "@effect/vitest"
import { Level } from "@tutor/domain"
import { DateTime } from "effect"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import {
  byBegun,
  courseRow,
  dayInside,
  firstCourse,
  goesOnWith,
  listedReviews,
  progressWords,
  reviewWhen,
  reviewWords,
  rosterOf,
  sessionName,
  type TodayReview,
  type TodayReviews,
  type TodayScreenOptions
} from "../src/logic.ts"
import * as native from "../src/native.ts"
import * as web from "../src/web.ts"
import { type Sent, button, itOnPhone, itOnWeb, named, onPhone, onWeb, send } from "./support/hosts.ts"

// Half past one on Saturday morning in Athens, which is still Friday in UTC.
const now = DateTime.makeZonedUnsafe("2026-12-18T23:30:00Z", { timeZone: "Europe/Athens" })
const from = (parts: Partial<DateTime.DateTime.PartsForMath>) => DateTime.add(now, parts)

const review = (key: string, hours: number): TodayReview => ({
  key,
  skill: `Skill ${key}`,
  course: "Plato's Meno",
  level: Level.make(2),
  at: from({ hours }),
  // Only one that's due can be reviewed.
  href: hours <= 0 ? `/s/meno?review=${key}` : undefined
})
const reviews = (o: Partial<TodayReviews>): TodayReviews => ({ due: 0, overdue: 0, oldest: [], next: null, ...o })
const course = (key: string, nextSkill: string | null = "Recollection") => ({
  key,
  title: `Course ${key}`,
  href: `/courses/${key}`,
  nextSkill
})
/** A course that says how far along it is, as the web app's do. */
const rich = (key: string, started: boolean, nextSkill: string | null = "Recollection") => ({
  ...course(key, nextSkill),
  started,
  skills: 9,
  learned: nextSkill === null ? 9 : started ? 2 : 0,
  sessionHref: `/s/${key}`
})

const today = (o: Partial<TodayScreenOptions<Sent>>): TodayScreenOptions<Sent> => ({
  now,
  teaching: [],
  reviews: reviews({}),
  courses: [],
  agent: "claude_code",
  onShowAll: send("showed all"),
  onConnect: send("connect"),
  coursesHref: "/courses",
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

  it("gives each course its next skill", () => {
    expect([courseRow(course("a")), courseRow(course("b", null))]).toEqual([
      { key: "a", title: "Course a", href: "/courses/a", detail: "Next: Recollection" },
      { key: "b", title: "Course b", href: "/courses/b", detail: "Every skill is taught" }
    ])
  })
})

describe("the first course", () => {
  it("starts with nothing set up, and offers to connect an agent only once it's known there is none", () => {
    for (const agent of [null, undefined, "claude_code"] as const) {
      expect(firstCourse(today({ agent }))).toMatchObject({
        level: 2,
        link: { label: "Choose a course", href: "/courses" }
      })
    }
    expect(firstCourse(today({ agent: null })).action).toEqual({ label: "Connect an agent", onPress: send("connect") })
    expect(firstCourse(today({ agent: "claude_code" })).body).toContain("You can also tell Claude Code")
    expect(firstCourse(today({ agent: "hosted" })).body).toContain("tell the hosted tutor")
  })

  it("claims no agent while nobody knows yet", () => {
    const unknown = firstCourse(today({ agent: undefined }))
    expect(unknown.action).toBeUndefined()
    expect(unknown.body).not.toMatch(/tell|connect/)
  })
})

describe("TodayScreen on the web", () => {
  const show = (o: Partial<TodayScreenOptions<Sent>>) => onWeb((h) => h.main.children(web.TodayScreen(h, today(o))))

  itOnWeb(
    "says what's due, and lists it by name with what comes later, each due one with its own way in",
    function* () {
      const play = yield* show({
        courses: [course("a")],
        reviews: reviews({
          due: 2,
          overdue: 1,
          oldest: [review("a", -30), review("b", -1)],
          laterToday: [review("c", 3)]
        })
      })
      const sheet = HtmlLocator.role("region", { name: "2 reviews are due, 1 of them overdue" })
      const listed = Locator.inside(sheet, HtmlLocator.role("list", { name: "Reviews to do" }))
      yield* play.expect(Locator.inside(listed, HtmlLocator.role("listitem"))).toHaveCount(3)
      yield* play.expect(Locator.inside(listed, Locator.text("Skill c"))).toExist()
      yield* play.expect(Locator.inside(listed, HtmlLocator.role("link"))).toHaveCount(2)
      yield* play
        .expect(Locator.inside(listed, HtmlLocator.role("link", { name: "Review Skill b" })))
        .toHaveAttributes({ href: "/s/meno?review=b" })
      // The rows are what there is to press.
      yield* play.expect(HtmlLocator.role("button")).toHaveCount(0)
    }
  )

  itOnWeb("offers the reviews it leaves out, until they're all listed", function* () {
    const oldest = Array.from({ length: 7 }, (_, i) => review(`${i}`, -i))
    const many = { courses: [course("a")], reviews: reviews({ due: 7, oldest }) }
    const play = yield* show(many)
    yield* play.expect(HtmlLocator.role("link", { name: /^Review Skill/ })).toHaveCount(5)
    yield* play.click(button("Show 2 more"))
    expect(play.root.model()).toEqual(["showed all"])
    const all = yield* show({ ...many, all: true })
    yield* all.expect(HtmlLocator.role("link", { name: /^Review Skill/ })).toHaveCount(7)
    yield* all.expect(HtmlLocator.role("button")).toHaveCount(0)
  })

  itOnWeb("draws no empty list when nothing is due, and leaves going on to the courses", function* () {
    const play = yield* show({ courses: [rich("a", true)], reviews: reviews({ next: from({ days: 2 }) }) })
    yield* play.expect(HtmlLocator.role("heading", { name: "Nothing is due", level: 2 })).toExist()
    yield* play.expect(HtmlLocator.role("list", { name: "Reviews to do" })).toHaveCount(0)
    yield* play.expect(HtmlLocator.role("link", { name: "Resume Course a: Recollection" })).toExist()
  })

  itOnWeb("keeps the courses begun apart from the rest, and gives each its map and its session", function* () {
    const play = yield* show({ courses: [rich("a", true), rich("b", false), rich("c", true, null)] })
    const begun = HtmlLocator.role("list", { name: "Keep going" })
    const fresh = HtmlLocator.role("list", { name: "Not started yet" })
    const link = (list: Locator.Locator, name: string) => Locator.inside(list, HtmlLocator.role("link", { name }))
    yield* play.expect(link(begun, "Course a")).toHaveAttributes({ href: "/courses/a" })
    yield* play.expect(link(begun, "Resume Course a: Recollection")).toHaveAttributes({ href: "/s/a" })
    yield* play.expect(link(begun, "Resume Course c")).toHaveText("Go over it again")
    yield* play.expect(link(fresh, "Start Course b: Recollection")).toHaveAttributes({ href: "/s/b" })
    yield* play.expect(Locator.inside(begun, Locator.text("2 learned, 7 to go"))).toExist()
    yield* play.expect(Locator.inside(begun, HtmlLocator.role("meter", { name: "Progress in Course a" }))).toExist()
    expect(play.root.text()).not.toContain("Up next")
    const allBegun = yield* show({ courses: [rich("a", true)] })
    yield* allBegun.expect(HtmlLocator.role("heading", { name: "Not started yet" })).toBeAbsent()
  })

  itOnWeb("heads the first course one level under the page", function* () {
    const empty = yield* show({ agent: null })
    yield* empty.expect(HtmlLocator.role("heading", { name: "Start your first course", level: 2 })).toExist()
  })
})

describe("the reviews by name", () => {
  it("lists the due ones, then later today's, and no more than five", () => {
    const keys = (o: Partial<TodayReviews>) => listedReviews({ reviews: reviews(o) }).map(({ key }) => key)
    const due = ["a", "b", "c", "d"].map((key) => review(key, -1))
    const later = [review("e", 3), review("f", 4)]
    expect(keys({ due: 2, oldest: due.slice(0, 2), laterToday: later })).toEqual(["a", "b", "e", "f"])
    expect(keys({ due: 4, oldest: due, laterToday: later })).toEqual(["a", "b", "c", "d", "e"])
    expect(keys({ laterToday: later })).toEqual(["e", "f"])
    const every = listedReviews({ all: true, reviews: reviews({ due: 4, oldest: due, laterToday: later }) })
    expect(every.map(({ key }) => key)).toEqual(["a", "b", "c", "d", "e", "f"])
    // Counted, but none of them sent along yet.
    expect(keys({ due: 2 })).toEqual([])
  })

  it("says how long each has waited, by the learner's calendar, or when it comes", () => {
    const when = (parts: Partial<DateTime.DateTime.PartsForMath>) =>
      reviewWhen({ ...review("x", 0), at: from(parts) }, now)
    expect([when({ hours: -1 }), when({ days: -1 }), when({ days: -4 }), when({ hours: 3 })]).toEqual([
      "Now",
      "Since yesterday",
      "Since 15 December",
      "At 04:30"
    ])
  })
})

describe("the course roster", () => {
  it("says how far along a course is, whatever its size", () => {
    const say = (started: boolean, learned: number, skills: number) => progressWords({ started, learned, skills })
    expect([say(true, 2, 9), say(true, 0, 9), say(true, 9, 9), say(true, 1, 1), say(false, 0, 9)]).toEqual([
      "2 learned, 7 to go",
      "0 learned, 9 to go",
      "All 9 learned",
      "1 learned",
      "Not started, 9 skills"
    ])
  })

  it("is drawn only once every course says how far along it is, and keeps their order", () => {
    expect(rosterOf([rich("a", true), course("b")])).toBeUndefined()
    const { begun, fresh } = byBegun(rosterOf([rich("a", true), rich("b", false), rich("c", true)]) ?? [])
    expect([begun.map(({ key }) => key), fresh.map(({ key }) => key)]).toEqual([["a", "c"], ["b"]])
  })

  it("says what a session goes on with", () => {
    expect([goesOnWith(rich("a", true)), goesOnWith(rich("a", true, null))]).toEqual([
      "Recollection",
      "Go over it again"
    ])
    expect([sessionName(rich("a", true)), sessionName(rich("a", false)), sessionName(rich("a", true, null))]).toEqual([
      "Resume Course a: Recollection",
      "Start Course a: Recollection",
      "Resume Course a"
    ])
  })
})

describe("TodayScreen on iOS", () => {
  itOnPhone("names each row's one action by what it's for", function* () {
    const play = yield* onPhone((h) =>
      native.TodayScreen(
        h,
        today({
          courses: [course("a")],
          reviews: reviews({ due: 1, oldest: [review("a", -1)] }),
          teaching: [{ agent: "claude_code", course: "Plato's Meno", href: "/s/1" }]
        })
      )
    )
    yield* play.expect(named("Watch Plato's Meno")).toExist()
    yield* play.expect(named("Reviews to do")).toHaveCount(1)
    yield* play.expect(named("Review Skill a")).toExist()
  })
})
