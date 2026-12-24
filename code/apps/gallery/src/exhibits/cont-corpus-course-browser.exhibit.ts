import { type CourseBrowserOptions, CourseBrowserState, type CourseResult } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { CourseBrowser, CourseSearch } from "@tutor/ui/corpus/web"
import { Schema } from "effect"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { composed } from "../core/draw.ts"
import { menoCourse } from "./cont-corpus-course-card.exhibit.ts"

const courses: ReadonlyArray<CourseResult> = [
  { key: "meno", ...menoCourse },
  {
    key: "ethics",
    title: "Nicomachean Ethics, Books 1 and 2",
    description: "What a good life is, and how character comes from habit.",
    skills: 18,
    sources: 1,
    visibility: "public",
    owner: "Jonas Weber",
    href: "#course-ethics"
  },
  {
    key: "protagoras",
    title: "Can virtue be taught?",
    description: "The Protagoras and the Meno, read side by side.",
    skills: 9,
    sources: 3,
    visibility: "public",
    owner: "Mei Tanaka",
    href: "#course-protagoras"
  },
  {
    key: "stoics",
    title: "The Stoics on what's up to us",
    description: "Epictetus and Seneca, on where to spend your effort.",
    skills: 14,
    sources: 4,
    visibility: "public",
    owner: "Luca Ferri",
    href: "#course-stoics"
  }
]

const isState = Schema.is(CourseBrowserState)

const browser = (ctx: Ctx): CourseBrowserOptions<Sync> => {
  const few = ctx.variants["results"] === "few"
  return {
    key: ctx.key("browser"),
    state: isState(ctx.state) ? ctx.state : "ready",
    query: ctx.state === "empty" ? "beekeeping" : ctx.state === "all" ? "" : "virtue",
    count: few ? 3 : 14,
    courses: few ? courses.slice(0, 3) : courses,
    onQuery: () => ctx.to("loading"),
    start: { label: "Start a course", emphasis: "primary", onPress: ctx.to(ctx.state) }
  }
}

export const courseBrowserExhibit = defineExhibit({
  id: "course-browser",
  title: "CourseBrowser",
  group: "Screens",
  summary: "Public courses, found by what they teach. The search is a part of its own, for the head of the page.",
  code: [
    "CourseSearch(h, { key, query, onQuery })",
    "CourseBrowser(h, { key, state, query, count, courses, onQuery, start })"
  ],
  variants: [axis("results", "Results", { many: "Many", few: "Three" })],
  states: {
    ready: ["Ready", "The courses that match. Screen readers hear how many."],
    all: ["Nothing typed", "Every public course."],
    loading: ["Loading", "Holds the space of three rows."],
    empty: ["No match", "Offers a course of the learner's own."]
  },
  mcp: false,
  defaultViewport: "desktop",
  ...composed(({ draw, Stack }, ctx) => {
    const options = browser(ctx)
    return Stack({ gap: 5 }).children(
      draw(CourseSearch<Sync>, IosCorpus.CourseSearch, options),
      draw(CourseBrowser<Sync>, IosCorpus.CourseBrowser, options)
    )
  })
})
