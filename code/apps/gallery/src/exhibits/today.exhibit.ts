import type { TodayCourse, TodayReview, TodayScreenOptions } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { TodayScreen } from "@tutor/ui/web"
import { Level } from "@tutor/domain"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { inTime, now } from "./samples.ts"

const oldest: ReadonlyArray<TodayReview> = [
  {
    key: "paradox",
    skill: "Meno's paradox",
    course: "Plato's Meno",
    level: Level.make(3),
    at: inTime({ days: -2 }),
    href: "#paradox"
  },
  {
    key: "recollection",
    skill: "Recollection",
    course: "Plato's Meno",
    level: Level.make(1),
    at: inTime({ hours: -2 }),
    href: "#recollection"
  },
  {
    key: "layers",
    skill: "Layers and services",
    course: "Effect 4",
    level: Level.make(4),
    at: inTime({ hours: -1 }),
    href: "#layers"
  }
]

const laterToday: ReadonlyArray<TodayReview> = [
  {
    key: "square",
    skill: "Doubling the square",
    course: "Plato's Meno",
    level: Level.make(2),
    at: inTime({ hours: 3 })
  },
  { key: "streams", skill: "Streams", course: "Effect 4", level: Level.make(3), at: inTime({ hours: 6 }) }
]

const meno: TodayCourse = {
  key: "meno",
  title: "Plato's Meno",
  href: "#meno",
  nextSkill: "Doubling the square",
  started: true,
  skills: 12,
  learned: 5,
  sessionHref: "#meno-session"
}
const courses: ReadonlyArray<TodayCourse> = [
  meno,
  {
    key: "effect",
    title: "Effect 4",
    href: "#effect",
    nextSkill: "Streams",
    started: true,
    skills: 18,
    learned: 2,
    sessionHref: "#effect-session"
  },
  {
    key: "logic",
    title: "Propositional logic",
    href: "#logic",
    nextSkill: "Truth tables",
    started: false,
    skills: 8,
    learned: 0,
    sessionHref: "#logic-session"
  }
]

const manyDue = [
  ...oldest,
  ...["Fibers", "Scopes", "Schedules", "Queues", "Tracing", "Testing with a clock"].map((skill, i) => ({
    key: skill,
    skill,
    course: "Effect 4",
    level: Level.make(3),
    at: inTime({ minutes: i * 5 - 50 }),
    href: "#review"
  }))
]

const nothingDue = { due: 0, overdue: 0, oldest: [], laterToday: [] }

const today = (ctx: Ctx): TodayScreenOptions<Sync> => {
  const stay = ctx.to(ctx.state)
  const base: TodayScreenOptions<Sync> = {
    now,
    teaching: [],
    reviews: { due: 3, overdue: 1, oldest, next: inTime({ days: 5 }), laterToday },
    courses: ctx.variants["courses"] === "one" ? [meno] : courses,
    agent: "claude_code",
    onShowAll: stay,
    onConnect: stay,
    coursesHref: "#courses"
  }
  const changes: Readonly<Record<string, Partial<TodayScreenOptions<Sync>>>> = {
    teaching: { teaching: [{ agent: "claude_code", course: "Plato's Meno", href: "#session" }] },
    many: { reviews: { due: 9, overdue: 1, oldest: manyDue, next: inTime({ days: 5 }) } },
    quiet: { reviews: { ...nothingDue, next: inTime({ days: 5 }) } },
    "quiet-later": { reviews: { ...nothingDue, next: inTime({ hours: 3 }), laterToday } },
    fresh: { reviews: { ...nothingDue, next: null } },
    empty: { reviews: { ...nothingDue, next: null }, courses: [], agent: null },
    "empty-connected": { reviews: { ...nothingDue, next: null }, courses: [] }
  }
  return { ...base, ...changes[ctx.state] }
}

export const todayScreenExhibit = defineExhibit({
  id: "today-screen",
  title: "Today",
  group: "Screens",
  summary:
    "What's due, counted and by name, each with its own way to review it. Then how far along each course is, and the ones not begun. It's the first thing a learner sees.",
  code: ["TodayScreen(h, { now, teaching, reviews, courses, agent, onShowAll, onConnect, coursesHref })"],
  variants: [axis("courses", "Courses", { several: "Several", one: "One" })],
  states: {
    due: ["Reviews due", "How many, then each by name, oldest first, and later today's."],
    many: ["Many reviews due", "The first five, and a button that shows the rest."],
    teaching: ["An agent is teaching", "One line on top, and a link to follow along."],
    quiet: ["Nothing due", "When the next review is, and a button to go on with the last course."],
    "quiet-later": ["Nothing due yet today", "What comes due later today, by name."],
    fresh: ["Nothing planned", "A course is there and nothing has been taught yet."],
    empty: ["No courses", "No agent is connected either, so that comes first."],
    "empty-connected": ["No courses, connected", "The agent makes the course, so ask it."]
  },
  mcp: false,
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => h.div.class("g-page").children(TodayScreen(h, today(ctx))),
  renderNative: (h, ctx) => IosUi.TodayScreen(h, today(ctx))
})
