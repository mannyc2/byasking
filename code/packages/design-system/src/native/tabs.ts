import type { Native } from "@effect/ui-native"
import { Segmented } from "@effect/ui-native/kit/Segmented"
import type { TabsOptions } from "../options/tabs.ts"
import { space } from "../tokens.ts"
import { kitHelper } from "./theme.ts"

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
          segments: o.tabs.map(({ label }) => label),
          selected: o.tabs.findIndex(({ value }) => value === o.value)
        },
        onChange: ({ index }) => {
          const picked = o.tabs[index]
          return picked === undefined ? undefined : o.onPick(picked.value)
        }
      }).prop("accessibilityLabel", o.label),
      h.view.key(o.value).children(panel)
    )
