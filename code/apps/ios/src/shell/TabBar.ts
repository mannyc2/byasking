/**
 * The four tabs at the foot of the screen, as iOS draws its own: an SF
 * Symbol over a short label, filled when it's the tab you're on, and the
 * number due on Today.
 */
import type { Native } from "@effect/ui-native"
import { Pressable, SafeArea, SFSymbol } from "@effect/ui-native/kit"
import { color, kitHelper, pressedStyle, textStyle } from "@tutor/design-system/native/theme"
import { layout, space } from "@tutor/design-system/tokens"
import { countText, navItemName } from "@tutor/ui/dashboard/logic"
import type { Tab } from "../routes.ts"

interface TabItem {
  readonly tab: Tab
  readonly label: string
  readonly symbol: string
}

export const TABS: ReadonlyArray<TabItem> = [
  { tab: "today", label: "Today", symbol: "sun.max" },
  { tab: "courses", label: "Courses", symbol: "books.vertical" },
  { tab: "history", label: "History", symbol: "clock.arrow.circlepath" },
  { tab: "settings", label: "Settings", symbol: "gearshape" }
]

/** Symbols with a filled form show it for the tab you're on, as iOS's own tab bars do. */
const FILLED: ReadonlySet<string> = new Set(["sun.max", "books.vertical", "gearshape"])
const symbolFor = (item: TabItem, current: boolean) =>
  current && FILLED.has(item.symbol) ? `${item.symbol}.fill` : item.symbol

export interface TabBarOptions<M> {
  readonly current: Tab
  /** Reviews due now, on Today's tab. */
  readonly due: number
  readonly onPick: (tab: Tab) => M
}

const Badge = <M>(h: Native.H<M>, count: number) =>
  h.view
    .props({ accessibilityElementsHidden: true })
    .style({
      position: "absolute",
      top: -4,
      left: 16,
      minWidth: 18,
      height: 18,
      paddingHorizontal: 5,
      borderRadius: 9,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: color.action
    })
    .children(
      h.text
        .style({ ...textStyle.small, lineHeight: 16, fontSize: 11, color: color.onAction })
        .children(countText(count))
    )

const TabButton = <M>(h: Native.H<M>, o: TabBarOptions<M>, item: TabItem) => {
  const current = item.tab === o.current
  const count = item.tab === "today" ? o.due : 0
  const tint = current ? color.text : color.textMuted
  const name = navItemName({ label: item.label, count, counted: "due" })
  return Pressable(h, { onPress: o.onPick(item.tab), props: { pressedStyle } })
    .key(item.tab)
    .props({ role: "tab", accessible: true, accessibilityLabel: name, accessibilityState: { selected: current } })
    .style({ flex: 1, minHeight: layout.touchTarget, alignItems: "center", justifyContent: "center", gap: 2 })
    .children(
      h.view.children(
        SFSymbol(h, {
          props: { name: symbolFor(item, current), size: 22, weight: current ? "semibold" : "regular", tint }
        }),
        count > 0 && Badge(h, count)
      ),
      h.text.style({ ...textStyle.small, fontSize: 11, lineHeight: 13, color: tint }).children(item.label)
    )
}

export const TabBar = <M>(h: Native.H<M>, o: TabBarOptions<M>) =>
  h.view
    .key("tab-bar")
    .props({ role: "tablist", accessibilityLabel: "Main" })
    .style({ borderTopWidth: 1, borderTopColor: color.line, backgroundColor: color.surface })
    .children(
      SafeArea(kitHelper(h)).children(
        h.view
          .style({ flexDirection: "row", paddingTop: space[1], paddingHorizontal: space[2] })
          .children(TABS.map((item) => TabButton(h, o, item)))
      )
    )
