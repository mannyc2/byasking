import { type Html, HtmlSubscription } from "effect/ui/html"
import type { AnnounceOptions, ScrollOptions } from "../options/scroll.ts"
import type { Shortcut } from "../options/shortcut.ts"

/** Content that scrolls inside the page. It takes focus, or the keyboard couldn't reach its end. */
export const Scroll = <M>(h: Html.H<M>, o: ScrollOptions) =>
  h.div.class("p-scroll").attrs({ role: "region", tabindex: "0", "aria-label": o.label, "data-axis": o.axis ?? "down" })

/** A change only screen readers hear. */
export const Announce = <M>(h: Html.H<M>, o: AnnounceOptions) =>
  (o.key === undefined ? h.div : h.div.key(o.key))
    .class("p-sr")
    .attr("aria-live", o.urgent === true ? "assertive" : "polite")
    .children(o.text)

/** Listens for a table of shortcuts, for a component's `subscriptions`. They rest while a dialog is open. */
export const shortcuts = <M>(table: ReadonlyArray<Shortcut<M>>) =>
  HtmlSubscription.shortcuts(
    table.map(({ key, mod, onPress, whileTyping }) => ({
      key,
      message: onPress,
      mod: mod ?? false,
      whileTyping: whileTyping ?? false
    }))
  )
