import type { CourseHeaderOptions, CourseViewer, CourseVisibility } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { CourseHeader } from "@tutor/ui/dashboard/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"

const viewerOf = <M>(ctx: RenderContext<M>): CourseViewer => {
  const picked = variantValue(ctx.variants, "viewer", "learner")
  return picked === "owner" || picked === "visitor" ? picked : "learner"
}

const visibilityOf = (state: string): CourseVisibility => (state === "private" || state === "public" ? state : "link")

const header = <M>(ctx: RenderContext<M>): CourseHeaderOptions<M> => {
  const stay = ctx.onSync({ state: ctx.state })
  return {
    title: "Plato's Meno",
    description: "Can virtue be taught? Recollection, the paradox of inquiry, and the slave boy's square.",
    viewer: viewerOf(ctx),
    owner: "Ada Lovelace",
    visibility: visibilityOf(ctx.state),
    version: 3,
    back: { label: "Courses", href: "#courses" },
    onStart: stay,
    onEdit: stay
  }
}

export const courseHeaderExhibit = defineExhibit({
  id: "course-header",
  title: "CourseHeader",
  group: "Components",
  kind: "component",
  summary: "A course's title, who made it, who sees it and which version, with one main thing to do.",
  code: ['CourseHeader(h, { title, viewer: "owner", owner, visibility: "private", version: 3, onStart, onEdit })'],
  variants: [
    {
      key: "viewer",
      label: "Looking",
      defaultValue: "learner",
      options: [
        { value: "learner", label: "A learner" },
        { value: "owner", label: "Who made it" },
        { value: "visitor", label: "A visitor" }
      ]
    }
  ],
  states: [
    { id: "link", label: "Shared by link", description: "Anyone with the link can see it." },
    { id: "private", label: "Private", description: "Only its owner sees it, so it carries a lock." },
    { id: "public", label: "Public", description: "Everyone can find it." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => h.div.class("g-page").children(CourseHeader(h, header(ctx))),
  renderNative: (h, ctx) => IosUi.CourseHeader(h, header(ctx))
})
