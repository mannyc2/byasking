import type { RosterCourse } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { CourseRoster } from "@tutor/ui/web"
import { type Ctx, defineExhibit } from "../core/define.ts"

/** Four courses: two begun, one not begun, and one with every skill taught. */
export const rosterCourses: ReadonlyArray<RosterCourse> = [
  {
    key: "meno",
    title: "Plato's Meno",
    href: "#meno",
    nextSkill: "Doubling the square",
    started: true,
    skills: 12,
    learned: 5,
    sessionHref: "#meno-session"
  },
  {
    key: "effect",
    title: "Effect 4",
    href: "#effect",
    nextSkill: "Structured concurrency",
    started: true,
    skills: 18,
    learned: 2,
    sessionHref: "#effect-session"
  },
  {
    key: "algebra",
    title: "Linear algebra",
    href: "#algebra",
    nextSkill: "Null space",
    started: false,
    skills: 14,
    learned: 0,
    sessionHref: "#algebra-session"
  },
  {
    key: "logic",
    title: "Propositional logic",
    href: "#logic",
    nextSkill: null,
    started: true,
    skills: 8,
    learned: 8,
    sessionHref: "#logic-session"
  }
]

const roster = (ctx: Ctx) => ({
  label: "Your courses",
  layout: ctx.state === "lines" ? ("lines" as const) : ("progress" as const),
  courses: rosterCourses
})

export const courseRosterExhibit = defineExhibit({
  id: "course-roster",
  title: "CourseRoster",
  group: "Components",
  summary:
    "The learner's courses: how far along each one is, and the skill its session goes on with. As lines, a name and a way to start.",
  code: ["CourseRoster(h, { label, layout, courses })"],
  states: {
    progress: ["Progress", "What's learned, what's left and what's next, in columns."],
    lines: ["Lines", "Courses not begun, which are quieter."]
  },
  mcp: false,
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => h.div.class("g-page").children(CourseRoster(h, roster(ctx))),
  renderNative: (h, ctx) => IosUi.CourseRoster(h, roster(ctx))
})
