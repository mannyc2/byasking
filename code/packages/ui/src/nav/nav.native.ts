import type { Native } from "@effect/ui-native"
import { Link as KitLink } from "@effect/ui-native/kit/Link"
import { Pressable as KitPressable } from "@effect/ui-native/kit/Pressable"
import { Text } from "@tutor/design-system/native"
import { glyph } from "@tutor/design-system/native/icon"
import { Emblem } from "../emblem/emblem.native.ts"
import { color, hue, pressedStyle, soft, textStyle } from "@tutor/design-system/native/theme"
import { layout, radius, space } from "@tutor/design-system/tokens"
import { countText, isNavLink, type NavItem, navItemName, type NavOptions, shownCount } from "./nav.logic.ts"

/** The count in its own place. In the action's colour where it's something to do, and quiet where it's only worth knowing. */
const Count = <M>(h: Native.Tags<M>, count: number, quiet: boolean) =>
  h.view
    .prop("accessibilityElementsHidden", true)
    .style({
      minWidth: 22,
      paddingHorizontal: 6,
      alignItems: "center",
      borderRadius: 11,
      backgroundColor: quiet ? hue.attention.fill : color.action
    })
    .children(
      h.text
        .style({
          ...textStyle.small,
          fontWeight: "700",
          color: quiet ? hue.attention.text : color.onAction,
          fontVariant: ["tabular-nums"]
        })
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
        ...(current ? { backgroundColor: soft.fill } : {})
      }

const inside = <M>(h: Native.Tags<M>, item: NavItem<M>, tab: boolean, quiet: boolean) => {
  const current = item.current === true
  const tint = current ? (tab ? color.action : soft.text) : color.textQuiet
  const count = shownCount(item)
  return [
    item.icon !== undefined && glyph(h, item.icon, tint, tab ? "body" : "label"),
    item.emblem !== undefined && Emblem(h, { title: item.emblem, size: "small" }),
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
      (tab
        ? h.view.style({ position: "absolute", top: 0, left: "55%" }).children(Count(h, count, quiet))
        : Count(h, count, quiet))
  ]
}

const entry = <M>(h: Native.Tags<M>, item: NavItem<M>, tab: boolean, quiet: boolean) => {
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
    .children(inside(h, item, tab, quiet))
}

/** On iOS a tab bar is a row at the foot, and the side nav a list. VoiceOver hears each item and its count in one go. */
export const Nav = <M>(h: Native.Tags<M>, o: NavOptions<M>) => {
  const orientation = o.orientation ?? "vertical"
  const tab = orientation === "tabBar"
  const list = h.view
    .props({ role: "list", accessibilityLabel: o.label })
    .style(
      orientation === "vertical"
        ? { gap: space[1] }
        : { flexDirection: "row", flexWrap: tab ? "nowrap" : "wrap", gap: tab ? 0 : space[2] }
    )
    .children(o.items.map((item) => entry(h, item, tab, o.quiet === true)))
  return o.title === undefined
    ? list
    : h.view
        .style({ gap: space[1] })
        .children(
          Text(h, { role: "small", tone: "muted" })
            .style({ paddingHorizontal: space[3], fontWeight: "600" })
            .children(o.title),
          list
        )
}
