import type { OpenTui } from "@effect/ui-opentui"
import { NavLink, Pressable, Text } from "@tutor/design-system/tui"
import { countWords, isNavLink, type NavItem, navItemName, type NavOptions } from "./nav.logic.ts"

/** The places to go, numbered: 1 goes to the first from anywhere. The count is said in full, so it isn't taken for a key. */
const entry = <M>(h: OpenTui.Tags<M>, item: NavItem<M>, at: number) => {
  const look = { label: item.label, emphasis: "bare", shortcut: String(at + 1) } as const
  const count = countWords(item)
  const current = item.current === true
  return h.box
    .key(item.key)
    .attr("aria-label", navItemName(item))
    .style({ flexDirection: "row", flexShrink: 0 })
    .children(
      isNavLink(item)
        ? NavLink(h, { ...look, href: item.href, current })
        : // Its number goes there, so Tab passes over it to what's on the screen.
          Pressable(h, { ...look, onPress: item.onPress, ...(current ? { pressed: true } : {}) }).style({
            focusable: false
          }),
      count !== undefined && Text(h, { role: "label", nowrap: true }).children(count)
    )
}

export const Nav = <M>(h: OpenTui.Tags<M>, o: NavOptions<M>) =>
  h.box
    .attr("aria-label", o.label)
    // In a narrow window the places take a second line, so none of them runs off the end.
    .style({
      flexDirection: o.orientation === "vertical" ? "column" : "row",
      flexWrap: "wrap",
      columnGap: 1,
      flexShrink: 1
    })
    .children(o.items.map((item, at) => entry(h, item, at)))
