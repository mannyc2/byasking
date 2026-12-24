import "@tutor/ui/dashboard.css"
import type { NavOptions } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { Nav } from "@tutor/ui/dashboard/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"
import { navItems } from "./cont-dashboard-samples.ts"

const due: Record<string, number> = { due: 4, none: 0, many: 140 }

/** Pressing an item marks it as the page the learner is on. */
const nav = (ctx: Ctx): NavOptions<Sync> => ({
  label: "Main",
  orientation: ctx.option("orientation", ["vertical", "horizontal", "tabBar"]),
  items: navItems(ctx.variants["current"] ?? "today", due[ctx.state] ?? 4, (key) => ctx.pick("current", key))
})

export const navExhibit = defineExhibit({
  id: "nav",
  title: "Nav",
  group: "Components",
  summary: "The places a learner moves between. A count has its own place beside the label, never inside it.",
  code: ['Nav(h, { label: "Main", orientation: "tabBar", items })'],
  variants: [
    axis("orientation", "Runs", { vertical: "Down the side", horizontal: "Along the top", tabBar: "As a tab bar" }),
    axis("current", "On the page", { today: "Today", courses: "Courses", history: "History", settings: "Settings" })
  ],
  states: {
    due: ["Reviews due", "Today carries how many are due. Screen readers hear it after the label."],
    none: ["Nothing due", "Zero draws nothing, so it never asks for a look."],
    many: ["Many due", "Past 99 it says 99+. Screen readers still hear the number."]
  },
  mcp: false,
  defaultViewport: "tablet",
  ...drawn(Nav<Sync>, IosUi.Nav, nav)
})
