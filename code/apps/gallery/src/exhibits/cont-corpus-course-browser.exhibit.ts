import { type CourseBrowserOptions, CourseBrowserState, type CourseResult } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { CourseBrowser } from "@tutor/ui/corpus/web"
import { Schema } from "effect"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"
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

const browser = <M>(ctx: RenderContext<M>): CourseBrowserOptions<M> => {
  const few = variantValue(ctx.variants, "results", "many") === "few"
  return {
    key: `browser:${ctx.instance}`,
    state: isState(ctx.state) ? ctx.state : "ready",
    query: ctx.state === "empty" ? "beekeeping" : ctx.state === "all" ? "" : "virtue",
    count: few ? 3 : 14,
    courses: few ? courses.slice(0, 3) : courses,
    onQuery: () => ctx.onSync({ state: "loading" }),
    start: { label: "Start a course", emphasis: "primary", onPress: ctx.onSync({ state: ctx.state }) }
  }
}

export const courseBrowserExhibit = defineExhibit({
  id: "course-browser",
  title: "CourseBrowser",
  group: "Screens",
  kind: "screen",
  summary: "Public courses, found by what they teach. It searches as the learner types.",
  code: ["CourseBrowser(h, { key, state, query, count, courses, onQuery, start })"],
  variants: [
    {
      key: "results",
      label: "Results",
      defaultValue: "many",
      options: [
        { value: "many", label: "Many" },
        { value: "few", label: "Three" }
      ]
    }
  ],
  states: [
    { id: "ready", label: "Ready", description: "How many match, in words, and then the courses." },
    { id: "all", label: "Nothing typed", description: "Every public course." },
    { id: "loading", label: "Loading", description: "Holds the space of three rows." },
    { id: "empty", label: "No match", description: "Offers a course of the learner's own." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => CourseBrowser(h, browser(ctx)),
  renderNative: (h, ctx) => IosCorpus.CourseBrowser(h, browser(ctx))
})
