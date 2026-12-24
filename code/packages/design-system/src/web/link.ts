import type { Html } from "effect/ui/html"
import type { NavLinkOptions } from "../options/link.ts"
import { glyph } from "./icon.ts"

/** A link to another page. The app's router follows it, so it needs no message. */
export const NavLink = <M>(h: Html.H<M>, o: NavLinkOptions) =>
  h.a
    .class(o.emphasis === undefined ? "p-link" : "p-press")
    .attr("data-emphasis", o.emphasis)
    .attr("data-size", o.size === "regular" ? undefined : o.size)
    .attr("data-icon-only", o.iconOnly === true ? "" : undefined)
    .attrs(o.iconOnly === true ? { "aria-label": o.label, title: o.label } : {})
    .attr("data-row", o.row === true ? "" : undefined)
    .attr("href", o.href)
    .attr("aria-current", o.current === true ? "page" : undefined)
    .children(
      o.icon !== undefined && o.iconAfter !== true && glyph(h, o.icon),
      o.iconOnly !== true && o.label,
      o.icon !== undefined && o.iconAfter === true && glyph(h, o.icon)
    )
