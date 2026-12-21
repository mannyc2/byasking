import type { RosterCourse } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { CourseRoster } from "@tutor/ui/web"
import { Level } from "@tutor/domain"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"

/** Four courses: one with reviews waiting, one begun, one not begun, and one with every skill taught. */
export const rosterCourses: ReadonlyArray<RosterCourse> = [
  {
    key: "meno",
    title: "Plato's Meno",
    href: "#meno",
    skills: 9,
    due: 2,
    nextSkill: "Doubling the square",
    nextSkillLevel: Level.make(2),
    sessionHref: "#meno-session"
  },
  {
    key: "effect",
    title: "Effect 4",
    href: "#effect",
    skills: 18,
    due: 0,
    nextSkill: "Structured concurrency",
    nextSkillLevel: Level.make(3),
    sessionHref: "#effect-session"
  },
  {
    key: "algebra",
    title: "Linear algebra",
    href: "#algebra",
    skills: 15,
    due: 0,
    nextSkill: "Null space",
    nextSkillLevel: Level.make(0),
    sessionHref: "#algebra-session"
  },
  {
    key: "logic",
    title: "Propositional logic",
    href: "#logic",
    skills: 6,
    due: 1,
    nextSkill: null,
    sessionHref: "#logic-session"
  }
]

const roster = <M>(ctx: RenderContext<M>) => ({
  label: "Your courses",
  courses:
    ctx.state === "own"
      ? rosterCourses.map((course) => ({ ...course, studioHref: `${course.href}-studio` }))
      : rosterCourses
})

export const courseRosterExhibit = defineExhibit({
  id: "course-roster",
  title: "CourseRoster",
  group: "Components",
  kind: "component",
  summary:
    "The learner's courses on one ruled sheet: how big each is, the skill it teaches next and how far along that is, what's due, and the ways in.",
  code: ["CourseRoster(h, { label, courses })"],
  variants: [],
  states: [
    { id: "today", label: "On Today", description: "Map and the way into each session." },
    { id: "own", label: "With the studio", description: "The learner's own courses also open in the studio." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => h.div.class("g-page").children(CourseRoster(h, roster(ctx))),
  renderNative: (h, ctx) => IosUi.CourseRoster(h, roster(ctx))
})
