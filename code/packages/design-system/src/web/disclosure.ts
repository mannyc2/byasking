import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { Collapsible } from "effect/ui/kit"
import type { DisclosureOptions } from "../options/disclosure.ts"
import { glyph } from "./icon.ts"

/** Shows more in place, on the kit Collapsible: find-in-page opens it too. */
export const Disclosure = <M>(h: Html.H<M>, o: DisclosureOptions<M>, content: View.Content<M, never>) =>
  Collapsible(h, {
    key: o.key,
    props: { open: o.open, hiddenUntilFound: true },
    onEmit: { Toggled: ({ open }) => o.onToggle(open), Settled: () => undefined },
    view: (parts) =>
      parts
        .root(h.div)
        .children(
          parts.trigger(h.button.class("p-disclosure-trigger")).children(glyph(h, "down"), o.label),
          parts.panel(h.div.class("p-disclosure-panel"))?.children(content)
        )
  })
