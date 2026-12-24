import type { CourseCardOptions } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { CourseCard } from "@tutor/ui/corpus/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"

export const menoCourse = {
  title: "Plato's Meno",
  description: "Whether virtue can be taught, and how anyone can look for what they don't know.",
  skills: 12,
  sources: 2,
  visibility: "public",
  owner: "Ada Okafor",
  href: "#course-meno"
} as const satisfies CourseCardOptions

const card = (ctx: Ctx): CourseCardOptions => {
  const layout = ctx.option("layout", ["row", "tile"])
  const { owner: _, ...own } = menoCourse
  return ctx.state === "own"
    ? { ...own, visibility: "private", progress: "6 of 12 skills at their level", layout }
    : { ...menoCourse, layout }
}

export const courseCardExhibit = defineExhibit({
  id: "course-card",
  title: "CourseCard",
  group: "Components",
  summary: "A course to open: what it teaches, whose it is, and how much is in it.",
  code: ["CourseCard(h, { layout, title, description, skills, sources, visibility, owner, progress, href })"],
  variants: [axis("layout", "Layout", { row: "Row", tile: "Tile" })],
  states: {
    public: ["Someone else's", "Says whose it is."],
    own: ["The learner's own", "How far they are, in words."]
  },
  mcp: false,
  defaultViewport: "desktop",
  ...drawn(CourseCard<Sync>, IosCorpus.CourseCard, card)
})
