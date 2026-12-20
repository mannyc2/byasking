import type { TodayCourse, TodayReview, TodayScreenOptions } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { TodayScreen } from "@tutor/ui/web"
import { Level } from "@tutor/domain"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"
import { inTime, now } from "./samples.ts"

const oldest: ReadonlyArray<TodayReview> = [
  { key: "paradox", skill: "Meno's paradox", course: "Plato's Meno", level: Level.make(3), at: inTime({ days: -2 }) },
  {
    key: "recollection",
    skill: "Recollection",
    course: "Plato's Meno",
    level: Level.make(1),
    at: inTime({ hours: -2 })
  },
  { key: "layers", skill: "Layers and services", course: "Effect 4", level: Level.make(4), at: inTime({ hours: -1 }) }
]

const meno: TodayCourse = { key: "meno", title: "Plato's Meno", href: "#meno", nextSkill: "Doubling the square" }
const courses: ReadonlyArray<TodayCourse> = [
  meno,
  { key: "effect", title: "Effect 4", href: "#effect", nextSkill: "Streams" },
  { key: "logic", title: "Propositional logic", href: "#logic", nextSkill: null }
]

const nothingDue = { due: 0, overdue: 0, oldest: [] }

const today = <M>(ctx: RenderContext<M>): TodayScreenOptions<M> => {
  const stay = ctx.onSync({ state: ctx.state })
  const base: TodayScreenOptions<M> = {
    now,
    teaching: [],
    reviews: { due: 3, overdue: 1, oldest, next: inTime({ days: 5 }) },
    courses: variantValue(ctx.variants, "courses", "several") === "one" ? [meno] : courses,
    agent: "claude_code",
    onStart: stay,
    onConnect: stay
  }
  switch (ctx.state) {
    case "teaching":
      return { ...base, teaching: [{ agent: "claude_code", course: "Plato's Meno", href: "#session" }] }
    case "quiet":
      return { ...base, reviews: { ...nothingDue, next: inTime({ days: 5 }) } }
    case "fresh":
      return { ...base, reviews: { ...nothingDue, next: null } }
    case "empty":
      return { ...base, reviews: { ...nothingDue, next: null }, courses: [], agent: null }
    case "empty-connected":
      return { ...base, reviews: { ...nothingDue, next: null }, courses: [] }
    default:
      return base
  }
}

export const todayScreenExhibit = defineExhibit({
  id: "today-screen",
  title: "Today",
  group: "Screens",
  kind: "screen",
  summary: "What's due, one thing to press, and the courses. It's the first thing a learner sees.",
  code: ["TodayScreen(h, { now, teaching, reviews, courses, agent, onStart, onConnect })"],
  variants: [
    {
      key: "courses",
      label: "Courses",
      defaultValue: "several",
      options: [
        { value: "several", label: "Several" },
        { value: "one", label: "One" }
      ]
    }
  ],
  states: [
    { id: "due", label: "Reviews due", description: "The oldest three, and a button that starts on them." },
    { id: "teaching", label: "An agent is teaching", description: "One line on top, and a link to follow along." },
    { id: "quiet", label: "Nothing due", description: "Says when the next one is. The button goes on with a course." },
    { id: "fresh", label: "Nothing planned", description: "A course is there and nothing has been taught yet." },
    { id: "empty", label: "No courses", description: "No agent is connected either, so that comes first." },
    { id: "empty-connected", label: "No courses, connected", description: "The agent makes the course, so ask it." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => h.div.class("g-page").children(TodayScreen(h, today(ctx))),
  renderNative: (h, ctx) => IosUi.TodayScreen(h, today(ctx))
})
