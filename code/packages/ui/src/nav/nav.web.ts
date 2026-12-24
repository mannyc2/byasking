import { Icon, ScreenReaderOnly } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { Emblem } from "../emblem/emblem.web.ts"
import { countText, countWords, isNavLink, type NavItem, type NavOptions, shownCount } from "./nav.logic.ts"

/** The icon, the label, and the count in its own place. Screen readers hear the count in words after the label. */
const inside = <M>(h: Html.H<M>, item: NavItem<M>, tab: boolean) => {
  const count = shownCount(item)
  const words = countWords(item)
  return [
    item.icon !== undefined && Icon(h, { name: item.icon, role: tab ? "small" : "label" }).key("icon"),
    item.emblem !== undefined && Emblem(h, { title: item.emblem, size: "small" }).key("emblem"),
    h.span.class("c-nav-label").key("label").children(item.label),
    count !== undefined &&
      h.span.class("c-nav-count").key("count").attr("aria-hidden", "true").children(countText(count)),
    words !== undefined && ScreenReaderOnly(h).key("words").children(`, ${words}`)
  ]
}

const entry = <M>(h: Html.H<M>, item: NavItem<M>, tab: boolean) => {
  const current = item.current === true ? "page" : undefined
  return isNavLink(item)
    ? h.a
        .class("c-nav-link")
        .attr("href", item.href)
        .attr("aria-current", current)
        .children(inside(h, item, tab))
    : h.button
        .class("c-nav-link")
        .attr("type", "button")
        .attr("aria-current", current)
        .on("click", item.onPress)
        .children(inside(h, item, tab))
}

export const Nav = <M>(h: Html.H<M>, o: NavOptions<M>) => {
  const orientation = o.orientation ?? "vertical"
  return h.nav
    .class("c-nav")
    .attrs({ "aria-label": o.label, "data-orientation": orientation, "data-quiet": o.quiet === true ? "" : undefined })
    .children(
      o.title !== undefined && h.p.class("c-nav-title").children(o.title),
      h.ul
        .class("c-nav-list")
        .children(o.items.map((item) => h.li.key(item.key).children(entry(h, item, orientation === "tabBar"))))
    )
}
