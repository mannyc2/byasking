import type { CourseCardOptions } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { CourseCard } from "@tutor/ui/corpus/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"

export const menoCourse = {
  title: "Plato's Meno",
  description: "Whether virtue can be taught, and how anyone can look for what they don't know.",
  skills: 12,
  sources: 2,
  visibility: "public",
  owner: "Ada Okafor",
  href: "#course-meno"
} as const satisfies CourseCardOptions

const card = <M>(ctx: RenderContext<M>): CourseCardOptions => {
  const layout = variantValue(ctx.variants, "layout", "row") === "tile" ? "tile" : "row"
  const { owner: _, ...own } = menoCourse
  return ctx.state === "own"
    ? { ...own, visibility: "private", progress: "6 of 12 skills at their level", layout }
    : { ...menoCourse, layout }
}

export const courseCardExhibit = defineExhibit({
  id: "course-card",
  title: "CourseCard",
  group: "Components",
  kind: "component",
  summary: "A course to open: what it teaches, whose it is, and how much is in it.",
  code: ["CourseCard(h, { layout, title, description, skills, sources, visibility, owner, progress, href })"],
  variants: [
    {
      key: "layout",
      label: "Layout",
      defaultValue: "row",
      options: [
        { value: "row", label: "Row" },
        { value: "tile", label: "Tile" }
      ]
    }
  ],
  states: [
    { id: "public", label: "Someone else's", description: "Says whose it is." },
    { id: "own", label: "The learner's own", description: "How far they are, in words." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => CourseCard(h, card(ctx)),
  renderNative: (h, ctx) => IosCorpus.CourseCard(h, card(ctx))
})
