import type { Native } from "@effect/ui-native"
import { Segmented } from "@effect/ui-native/kit/Segmented"
import type { Tab, TabsOptions } from "../options/tabs.ts"
import { space } from "../tokens.ts"
import { kitHelper } from "./theme.ts"

/** A segment holds only words, so a count joins the name. */
const segment = (tab: Tab<string>): string => (tab.count === undefined ? tab.label : `${tab.label} ${tab.count}`)

/** The system's segmented control over the view of the one picked. */
export const Tabs = <M, V extends string, R = never>(
  h: Native.Tags<M>,
  o: TabsOptions<M, V>,
  panel: Native.NoTextInput<M, R>
) =>
  h.view
    .key(o.key)
    .style({ gap: space[5] })
    .children(
      Segmented(kitHelper(h), {
        props: {
          segments: o.tabs.map(segment),
          selected: o.tabs.findIndex(({ value }) => value === o.value)
        },
        onChange: ({ index }) => {
          const picked = o.tabs[index]
          return picked === undefined ? undefined : o.onPick(picked.value)
        }
      }).prop("accessibilityLabel", o.label),
      h.view.key(o.value).children(panel)
    )
