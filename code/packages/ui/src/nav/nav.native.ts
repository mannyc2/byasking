import type { Native } from "@effect/ui-native"
import { Link as KitLink } from "@effect/ui-native/kit/Link"
import { Pressable as KitPressable } from "@effect/ui-native/kit/Pressable"
import { Icon } from "@tutor/design-system/native"
import { color, pressedStyle, textStyle } from "@tutor/design-system/native/theme"
import { layout, radius, space } from "@tutor/design-system/tokens"
import { countText, isNavLink, type NavItem, navItemName, type NavOptions, shownCount } from "./nav.logic.ts"

/** The count in its own place: a ring of ink beside the label, never inside it. */
const Count = <M>(h: Native.Tags<M>, count: number) =>
  h.view
    .prop("accessibilityElementsHidden", true)
    .style({
      minWidth: 22,
      paddingHorizontal: space[1],
      alignItems: "center",
      borderWidth: 1,
      borderColor: color.lineStrong,
      borderRadius: radius[3],
      backgroundColor: color.surface
    })
    .children(
      h.text
        .style({ ...textStyle.small, fontWeight: "600", color: color.text, fontVariant: ["tabular-nums"] })
        .children(countText(count))
    )

const look = (tab: boolean, current: boolean): Native.ViewStyle =>
  tab
    ? {
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: 0,
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
        minHeight: layout.touchTarget,
        paddingVertical: space[1]
      }
    : {
        flexDirection: "row",
        alignItems: "center",
        gap: space[2],
        minHeight: layout.touchTarget,
        paddingHorizontal: space[3],
        borderRadius: radius[2],
        ...(current ? { backgroundColor: color.sunken } : {})
      }

const inside = <M>(h: Native.Tags<M>, item: NavItem<M>, tab: boolean) => {
  const current = item.current === true
  const tint = current ? color.text : color.textQuiet
  const count = shownCount(item)
  return [
    item.icon !== undefined &&
      Icon(h, { name: item.icon, role: tab ? "body" : "label", tone: current ? "default" : "quiet" }),
    h.text
      .style({
        ...textStyle[tab ? "small" : "label"],
        color: tint,
        ...(current ? { fontWeight: "600" } : {}),
        ...(tab ? {} : { flexGrow: 1, flexShrink: 1 })
      })
      .prop("numberOfLines", 1)
      .children(item.label),
    count !== undefined &&
      (tab ? h.view.style({ position: "absolute", top: 0, left: "55%" }).children(Count(h, count)) : Count(h, count))
  ]
}

const entry = <M>(h: Native.Tags<M>, item: NavItem<M>, tab: boolean) => {
  const a11y = {
    accessible: true,
    accessibilityLabel: navItemName(item),
    accessibilityState: { selected: item.current === true }
  }
  const base = isNavLink(item)
    ? KitLink(h, { href: item.href, props: { pressedStyle } }).props(a11y)
    : KitPressable(h, { onPress: item.onPress, props: { pressedStyle } }).props({ ...a11y, role: "button" })
  return base
    .key(item.key)
    .style(look(tab, item.current === true))
    .children(inside(h, item, tab))
}

/** On iOS a tab bar is a row at the foot, and the side nav a list. VoiceOver hears each item and its count in one go. */
export const Nav = <M>(h: Native.Tags<M>, o: NavOptions<M>) => {
  const orientation = o.orientation ?? "vertical"
  const tab = orientation === "tabBar"
  return h.view
    .props({ role: "list", accessibilityLabel: o.label })
    .style(
      orientation === "vertical"
        ? { gap: space[1] }
        : { flexDirection: "row", flexWrap: tab ? "nowrap" : "wrap", gap: tab ? 0 : space[2] }
    )
    .children(o.items.map((item) => entry(h, item, tab)))
}
