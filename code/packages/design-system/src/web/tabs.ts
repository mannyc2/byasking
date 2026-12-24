import { Effect } from "effect"
import { Component, Mount, type View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { Tabs as KitTabs } from "effect/ui/kit"
import type { TabsOptions } from "../options/tabs.ts"
import { glyph } from "./icon.ts"

/** A phone shows the first few tabs of a long row, so a link to a later one opens with it in sight. */
const Reveal = Mount.make("Tabs.Reveal", {}, (tab: HTMLElement) =>
  Effect.sync(() => {
    const row = tab.parentElement
    if (row !== null && row.scrollWidth > row.clientWidth) {
      row.scrollLeft = tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2
    }
    return Component.noop
  })
)

/** A window made narrower turns the column into a row, so the picked tab is brought into sight again then. */
const tabButton = <M>(h: Html.H<M>, value: string, open: boolean, vertical: boolean) => {
  const button = h.button.key(value).class("p-tab")
  return open && !vertical ? button.onMount(Reveal()) : button
}

/** The tabs and the view of the one picked, on the kit Tabs: arrow keys move between them. */
export const Tabs = <M, V extends string>(h: Html.H<M>, o: TabsOptions<M, V>, panel: View.Content<M, never>) =>
  KitTabs(h, {
    key: o.key,
    props: {
      value: o.value,
      tabs: o.tabs.map(({ value }) => ({ value })),
      orientation: o.vertical === true ? "vertical" : "horizontal"
    },
    onEmit: {
      Selected: ({ value }) => {
        const picked = o.tabs.find((tab) => tab.value === value)
        return picked === undefined ? undefined : o.onPick(picked.value)
      }
    },
    view: (tabs) =>
      tabs.root(h.div.class("p-tabs")).children(
        tabs.list(h.div.class("p-tab-list").attr("aria-label", o.label)).children(
          o.tabs.map(({ count, icon, label, value }) =>
            tabs.tab({ element: tabButton(h, value, value === o.value, o.vertical === true), value }).children(
              icon !== undefined && glyph(h, icon),
              // A space the layout doesn't draw keeps the count its own word in the tab's name.
              count === undefined ? label : `${label} `,
              count !== undefined && h.span.class("p-tab-count").children(String(count))
            )
          )
        ),
        tabs.panel({ element: h.div.class("p-tab-panel"), value: o.value })?.children(panel)
      )
  })
