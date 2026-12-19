import type { Html } from "effect/ui/html"
import type { WordState } from "../options/clock.ts"

/** One word on the text clock. Waiting words are drawn faint and hidden from screen readers. */
export const Word = <M>(h: Html.H<M>, state: WordState) =>
  h.span
    .class("p-word")
    .attr("data-state", state)
    .attr("aria-hidden", state === "waiting" ? "true" : undefined)
