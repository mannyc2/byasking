import type { CourseHeaderOptions } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { CourseHeader } from "@tutor/ui/dashboard/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"

const header = (ctx: Ctx): CourseHeaderOptions<Sync> => {
  const stay = ctx.to(ctx.state)
  return {
    title: "Plato's Meno",
    description: "Can virtue be taught? Recollection, the paradox of inquiry, and the slave boy's square.",
    viewer: ctx.option("viewer", ["learner", "owner", "visitor"]),
    back: { label: "Courses", href: "#courses" },
    onStart: stay,
    onEdit: stay
  }
}

export const courseHeaderExhibit = defineExhibit({
  id: "course-header",
  title: "CourseHeader",
  group: "Components",
  summary: "A course's title, with one main thing to do. Only who made it can edit it.",
  code: ['CourseHeader(h, { title, viewer: "owner", onStart, onEdit })'],
  variants: [axis("viewer", "Looking", { learner: "A learner", owner: "Who made it", visitor: "A visitor" })],
  states: {
    ready: ["Ready", "The one main button says what a press comes to for who's looking."]
  },
  mcp: false,
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => h.div.class("g-page").children(CourseHeader(h, header(ctx))),
  renderNative: (h, ctx) => IosUi.CourseHeader(h, header(ctx))
})
