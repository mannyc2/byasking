import { Icon } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { badgeIcon, type BadgeOptions } from "./badge.logic.ts"

export const Badge = <M>(h: Html.H<M>, o: BadgeOptions) => {
  const icon = badgeIcon(o)
  return h.span
    .class("c-badge")
    .attr("data-tone", o.tone ?? "neutral")
    .children(icon !== undefined && Icon(h, { name: icon, role: "small" }), h.span.children(o.label))
}
