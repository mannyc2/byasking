import type { Html } from "effect/ui/html"
import { type StatOptions, statWords } from "./stat.logic.ts"

/** A few numbers side by side. They wrap on a phone, and each keeps its words. */
export const Stats = <M>(h: Html.H<M>, stats: ReadonlyArray<StatOptions>) =>
  h.ul.class("c-stats").children(
    stats.map((stat) =>
      h.li
        .key(stat.label)
        .class("c-stat")
        .children(
          h.span.class("c-stat-value").attr("aria-hidden", "true").children(stat.value),
          h.span.class("c-stat-label").attr("aria-hidden", "true").children(stat.label),
          h.span.class("p-sr").children(statWords(stat))
        )
    )
  )
