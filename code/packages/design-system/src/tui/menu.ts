/** What shows more, or one of a few: disclosures, menus and tabs. */
import type { OpenTui } from "@effect/ui-opentui"
import type { DisclosureOptions } from "../options/disclosure.ts"
import { type MenuItem, menuName, type MenuOptions } from "../options/menu.ts"
import type { TabsOptions } from "../options/tabs.ts"
import { Pressable } from "./action.ts"
import { OnEscape } from "./keys.ts"
import { color } from "./theme.ts"

/** How every list to pick from looks: the row the keyboard is on is in ink. */
const selectLook = {
  backgroundColor: color.surface,
  focusedBackgroundColor: color.surface,
  textColor: color.text,
  focusedTextColor: color.text,
  selectedBackgroundColor: color.action,
  selectedTextColor: color.onAction,
  showDescription: false
} as const

/** Shows more in place. */
export const Disclosure = <M, R = never>(
  h: OpenTui.Tags<M>,
  o: DisclosureOptions<M>,
  content: OpenTui.NoTextInput<M, R>
) =>
  h.box
    .key(o.key)
    .style({ flexDirection: "column" })
    .children(
      Pressable(h, {
        label: o.label,
        icon: o.open ? "down" : "forward",
        emphasis: "bare",
        onPress: o.onToggle(!o.open)
      }).attr("aria-expanded", String(o.open)),
      o.open && h.box.style({ flexDirection: "column", paddingLeft: 3, paddingBottom: 1 }).children(content)
    )

/** The one in use has its check before it, since a list here has no column for one. */
const rowOf = ({ label, picked }: MenuItem<string>) => (picked === true ? `\u2713 ${label}` : label)

/**
 * A few things to do to one thing. Open, it's a list in place under its
 * button: the arrows move, Enter picks and Escape closes.
 */
export const Menu = <M, V extends string>(h: OpenTui.Tags<M>, o: MenuOptions<M, V>) =>
  h.box
    .key(o.key)
    .style({ flexDirection: "column", alignItems: "flex-start", flexShrink: 0 })
    .children(
      Pressable(h, {
        label: o.trigger?.label ?? o.label,
        icon: o.trigger?.label === undefined ? "more" : "down",
        iconOnly: o.trigger?.label === undefined,
        emphasis: "bare",
        onPress: o.onToggle(!o.open)
      })
        .attr("aria-expanded", String(o.open))
        .attr("aria-label", menuName(o)),
      o.open &&
        h.box
          .key("items")
          .style({
            border: true,
            borderStyle: "rounded",
            borderColor: color.lineStrong,
            focusedBorderColor: color.focus,
            backgroundColor: color.surface
          })
          .title(o.label)
          .children(
            OnEscape(h, o.onToggle(false)),
            h.select
              .attr("aria-label", o.label)
              .options(o.items.map((item) => ({ name: rowOf(item), description: "" })))
              .focused(true)
              .on("itemSelected", ({ index }) => {
                const picked = o.items[index]
                return picked === undefined ? undefined : o.onPick(picked.value)
              })
              .style({
                ...selectLook,
                height: Math.max(1, o.items.length),
                width: Math.max(o.label.length, ...o.items.map((item) => rowOf(item).length)) + 6
              })
          )
    )

/** Switches between a few views that share a place. Each tab is a stop for the keyboard. */
export const Tabs = <M, V extends string, R = never>(
  h: OpenTui.Tags<M>,
  o: TabsOptions<M, V>,
  panel: OpenTui.NoTextInput<M, R>
) => {
  const tabs = h.box
    .attr("aria-label", o.label)
    .style({
      flexDirection: o.vertical === true ? "column" : "row",
      flexWrap: o.vertical === true ? "no-wrap" : "wrap",
      columnGap: 1,
      flexShrink: 0
    })
    .children(
      o.tabs.map(({ label, value }) =>
        Pressable(h, {
          label,
          emphasis: value === o.value ? "primary" : "bare",
          onPress: o.onPick(value)
        })
          .key(value)
          .attr("aria-selected", String(value === o.value))
      )
    )
  return h.box
    .key(o.key)
    .style({
      flexDirection: o.vertical === true ? "row" : "column",
      gap: o.vertical === true ? 3 : 1
    })
    .children(tabs, h.box.key(o.value).style({ flexDirection: "column", flexGrow: 1, flexShrink: 1 }).children(panel))
}
