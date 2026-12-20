import "@tutor/ui/dashboard.css"
import type { NavOptions, NavOrientation } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { Nav } from "@tutor/ui/dashboard/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"
import { navItems } from "./cont-dashboard-samples.exhibit.ts"

const orientationOf = <M>(ctx: RenderContext<M>): NavOrientation => {
  const picked = variantValue(ctx.variants, "orientation", "vertical")
  return picked === "horizontal" || picked === "tabBar" ? picked : "vertical"
}

const due: Record<string, number> = { due: 4, none: 0, many: 140 }

/** Pressing an item marks it as the page the learner is on. */
const nav = <M>(ctx: RenderContext<M>): NavOptions<M> => ({
  label: "Main",
  orientation: orientationOf(ctx),
  items: navItems(variantValue(ctx.variants, "current", "today"), due[ctx.state] ?? 4, (key) =>
    ctx.onSync({ variants: { ...ctx.variants, current: key } })
  )
})

export const navExhibit = defineExhibit({
  id: "nav",
  title: "Nav",
  group: "Components",
  kind: "component",
  summary: "The places a learner moves between. A count has its own place beside the label, never inside it.",
  code: ['Nav(h, { label: "Main", orientation: "tabBar", items })'],
  variants: [
    {
      key: "orientation",
      label: "Runs",
      defaultValue: "vertical",
      options: [
        { value: "vertical", label: "Down the side" },
        { value: "horizontal", label: "Along the top" },
        { value: "tabBar", label: "As a tab bar" }
      ]
    },
    {
      key: "current",
      label: "On the page",
      defaultValue: "today",
      options: [
        { value: "today", label: "Today" },
        { value: "courses", label: "Courses" },
        { value: "history", label: "History" },
        { value: "settings", label: "Settings" }
      ]
    }
  ],
  states: [
    {
      id: "due",
      label: "Reviews due",
      description: "Today carries how many are due. Screen readers hear it after the label."
    },
    { id: "none", label: "Nothing due", description: "Zero draws nothing, so it never asks for a look." },
    { id: "many", label: "Many due", description: "Past 99 it says 99+. Screen readers still hear the number." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "tablet",
  renderWeb: (h, ctx) => Nav(h, nav(ctx)),
  renderNative: (h, ctx) => IosUi.Nav(h, nav(ctx))
})
