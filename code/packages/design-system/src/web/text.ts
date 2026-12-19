/**
 * Text. One decorator with a role from the type scale and a tone. Headings
 * are `text(h.h1, { role: "title" })`: the element carries the meaning,
 * the role carries the look, and the two never have to agree.
 */
import type { Html } from "effect/ui/html"
import { type HeadingLevel, headingRoles, type TextOptions } from "../options/text.ts"
import { decorator } from "./layout.ts"

export const text = decorator<TextOptions>((el, o = {}) =>
  el
    .class("p-text")
    .attr("data-role", o.role)
    .attr("data-tone", o.tone === "default" ? undefined : o.tone)
    .attr("data-nowrap", o.nowrap === true ? "" : undefined)
    .attr("data-numeric", o.numeric === true ? "" : undefined)
)

/** A paragraph. */
export const Text = <M>(h: Html.H<M>, o: TextOptions = {}) => text(h.p, o)
/** Inline text inside a row or a sentence. */
export const Span = <M>(h: Html.H<M>, o: TextOptions = {}) => text(h.span, o)

/** A heading at a document level, with a sensible default role for the level. */
export const Heading = <M>(h: Html.H<M>, level: HeadingLevel, o: TextOptions = {}) => {
  const options = { role: headingRoles[level], ...o }
  return level === 1 ? text(h.h1, options) : level === 2 ? text(h.h2, options) : text(h.h3, options)
}

/** Text only screen readers hear. */
export const ScreenReaderOnly = <M>(h: Html.H<M>) => h.span.class("p-sr")
