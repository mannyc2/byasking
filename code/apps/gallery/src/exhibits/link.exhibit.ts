import * as Ios from "@tutor/design-system/native"
import { NavLink } from "@tutor/design-system/web"
import type { NavLinkOptions } from "@tutor/design-system/options"
import { defineExhibit, type Sync } from "../core/define.ts"
import { composed } from "../core/draw.ts"

export const linkExhibit = defineExhibit({
  id: "nav-link",
  title: "NavLink",
  group: "Primitives",
  summary: "A way to another page: underlined in text, or looking like a button when it's the next thing to do.",
  code: [
    'NavLink(h, { label: "Plato\'s Meno", href: AppRoute.Course.href({ params }) })',
    'NavLink(h, { label: "Start review", href, emphasis: "primary" })'
  ],
  states: {
    idle: ["Elsewhere", "Each one leads to another page."],
    current: ["On this page", "The page the learner is on loses its underline, or sits in a well."]
  },
  defaultViewport: "tablet",
  ...composed(({ draw, Row, Stack }, ctx) => {
    // Back to this very frame, so following a link leaves everything about it as it was.
    const href = ctx.here ?? "#"
    const current = ctx.state === "current"
    const link = (options: Omit<NavLinkOptions, "href">) => draw(NavLink<Sync>, Ios.NavLink, { ...options, href })
    return Stack(ctx.surface === "ios" ? { gap: 5 } : { gap: 5, align: "start" }).children(
      Row({ gap: 1 }).children([
        link({ label: "Today", emphasis: "bare", current }).key("Today"),
        link({ label: "Courses", emphasis: "bare" }).key("Courses"),
        link({ label: "Settings", emphasis: "bare", icon: "settings" }).key("Settings")
      ]),
      link({ label: "Plato's Meno", current }),
      link({ label: "Start review", emphasis: "primary" })
    )
  })
})
