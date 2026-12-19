import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { Tabs as KitTabs } from "effect/ui/kit"
import type { TabsOptions } from "../options/tabs.ts"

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
      tabs
        .root(h.div.class("p-tabs"))
        .children(
          tabs
            .list(h.div.class("p-tab-list").attr("aria-label", o.label))
            .children(
              o.tabs.map(({ label, value }) =>
                tabs.tab({ element: h.button.key(value).class("p-tab"), value }).children(label)
              )
            ),
          tabs.panel({ element: h.div.class("p-tab-panel"), value: o.value })?.children(panel)
        )
  })
