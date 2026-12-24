import { Announce, Pressable, Row, SelectField } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { clearFilters, type FilterBarOptions, filterField, filterSummary } from "./filter-bar.logic.ts"

/** A small menu each, side by side. What's picked says what it filters by, so the label is only for screen readers. */
export const FilterBar = <M>(h: Html.H<M>, o: FilterBarOptions<M>) => {
  const clear = clearFilters(o)
  return Row(h, { gap: 2, wrap: true })
    .attrs({ role: "group", "aria-label": o.label })
    .children(
      o.filters.map((filter) =>
        h.div
          .class("c-filter")
          .key(filter.key)
          .attr("data-on", filter.value === filter.all ? undefined : "")
          .children(SelectField(h, { ...filterField(o, filter), hideLabel: true }))
      ),
      clear !== undefined && Pressable(h, clear),
      Announce(h, { text: filterSummary(o.filters) })
    )
}
