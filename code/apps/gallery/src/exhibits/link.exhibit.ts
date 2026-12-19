import * as Ios from "@tutor/design-system/native"
import type { NavLinkOptions } from "@tutor/design-system/options"
import { NavLink, Row, Stack } from "@tutor/design-system/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"

const links = (ctx: RenderContext<unknown>) => {
  // Back to this exhibit, so following a link doesn't leave it.
  const href = `#exhibit=nav-link&surface=${ctx.surface}&theme=${ctx.theme}&state=${ctx.state}`
  const current = ctx.state === "current"
  return {
    text: { label: "Plato's Meno", href, current },
    nav: [
      { label: "Today", href, emphasis: "bare", current },
      { label: "Courses", href, emphasis: "bare" },
      { label: "Settings", href, emphasis: "bare", icon: "settings" }
    ],
    button: { label: "Start review", href, emphasis: "primary" }
  } satisfies { text: NavLinkOptions; nav: ReadonlyArray<NavLinkOptions>; button: NavLinkOptions }
}

export const linkExhibit = defineExhibit({
  id: "nav-link",
  title: "NavLink",
  group: "Primitives",
  kind: "primitive",
  summary: "A way to another page: underlined in text, or looking like a button when it's the next thing to do.",
  code: [
    'NavLink(h, { label: "Plato\'s Meno", href: AppRoute.Course.href({ params }) })',
    'NavLink(h, { label: "Start review", href, emphasis: "primary" })'
  ],
  variants: [],
  states: [
    { id: "idle", label: "Elsewhere", description: "Each one leads to another page." },
    {
      id: "current",
      label: "On this page",
      description: "The page the learner is on loses its underline, or sits in a well."
    }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "tablet",
  renderWeb: (h, ctx) => {
    const { button, nav, text } = links(ctx)
    return Stack(h, { gap: 5, align: "start" }).children(
      Row(h, { gap: 1 }).children(nav.map((link) => NavLink(h, link).key(link.label))),
      NavLink(h, text),
      NavLink(h, button)
    )
  },
  renderNative: (h, ctx) => {
    const { button, nav, text } = links(ctx)
    return Ios.Stack(h, { gap: 5 }).children(
      Ios.Row(h, { gap: 1 }).children(nav.map((link) => Ios.NavLink(h, link).key(link.label))),
      Ios.NavLink(h, text),
      Ios.NavLink(h, button)
    )
  }
})
