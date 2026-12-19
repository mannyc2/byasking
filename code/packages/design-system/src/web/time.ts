import { DateTime } from "effect"
import type { Html } from "effect/ui/html"
import { exactTime, isLoose, type TimeOptions, timeWords } from "../options/time.ts"
import { text } from "./text.ts"

/** Dates and times in words. The exact moment shows on hover, and screen readers hear it after the words. */
export const Time = <M>(h: Html.H<M>, o: TimeOptions) =>
  text(h.time, o)
    .attr("datetime", DateTime.formatIso(o.at))
    .attr("title", exactTime(o))
    .children(timeWords(o), isLoose(o) && h.span.class("p-sr").children(`, ${exactTime(o)}`))
