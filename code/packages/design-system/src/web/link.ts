import type { Html } from "effect/ui/html"
import type { NavLinkOptions } from "../options/link.ts"
import { glyph } from "./icon.ts"

/** A link to another page. The app's router follows it, so it needs no message. */
export const NavLink = <M>(h: Html.H<M>, o: NavLinkOptions) =>
  h.a
    .class(o.emphasis === undefined ? "p-link" : "p-press")
    .attr("data-emphasis", o.emphasis)
    .attr("href", o.href)
    .attr("aria-current", o.current === true ? "page" : undefined)
    .children(o.icon !== undefined && glyph(h, o.icon), o.label)
