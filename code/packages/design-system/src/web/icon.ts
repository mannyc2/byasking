import type { Html } from "effect/ui/html"
import { type IconName, type IconOptions, icons } from "../options/icon.ts"
import { text } from "./text.ts"

/** The drawing alone, in the colour and size of the text around it. For use inside another primitive. */
export const glyph = <M>(h: Html.H<M>, name: IconName) =>
  h.svg
    .class("p-icon")
    .attrs({ viewBox: "0 0 24 24", "aria-hidden": "true" })
    .children(h.path.attr("d", icons[name].path))

export const Icon = <M>(h: Html.H<M>, o: IconOptions) =>
  text(h.span, { role: o.role ?? "body", ...(o.tone === undefined ? {} : { tone: o.tone }) })
    .style({ display: "inline-flex", flexShrink: "0" })
    .attr("role", o.label === undefined ? undefined : "img")
    .attr("aria-label", o.label)
    .children(glyph(h, o.name))
