import { Announce, ChoiceGroup, Pressable, Row, row, SelectField, Sheet, Span, Stack } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import {
  clearFilters,
  type Filter,
  type FilterBarOptions,
  filterControl,
  filterCount,
  filterField,
  filterSheetButton,
  filterSummary,
  usesSheet
} from "./filter-bar.logic.ts"

const control = <M>(h: Html.H<M>, o: FilterBarOptions<M>, filter: Filter<M>) =>
  filterControl(filter) === "choice"
    ? ChoiceGroup(h, { ...filterField(o, filter), layout: "segmented" })
    : SelectField(h, filterField(o, filter))

const controls = <M>(h: Html.H<M>, o: FilterBarOptions<M>) =>
  o.filters.map((filter) =>
    h.div
      .class("c-filter")
      .key(filter.key)
      .children(control(h, o, filter))
  )

/** Side by side on a wide window. On a phone, one button opens them in a sheet, with how many are on beside it. */
export const FilterBar = <M>(h: Html.H<M>, o: FilterBarOptions<M>) => {
  const clear = clearFilters(o)
  const announce = Announce(h, { text: filterSummary(o.filters) })
  if (!usesSheet(o) || o.sheet === undefined) {
    return row(h.div.class("c-filters"), { gap: 4, wrap: true, align: "end" })
      .attrs({ role: "group", "aria-label": o.label })
      .children(controls(h, o), clear !== undefined && Pressable(h, clear), announce)
  }
  const count = filterCount(o.filters)
  return Row(h, { gap: 3 }).children(
    Pressable(h, filterSheetButton(o)),
    count !== undefined && Span(h, { role: "small", tone: "quiet", nowrap: true }).children(count),
    clear !== undefined && Pressable(h, clear),
    Sheet(
      h,
      { key: `${o.key}:sheet`, open: o.sheet.open, title: o.label, onClose: o.sheet.onToggle(false) },
      Stack(h, { gap: 5, align: "start" }).children(controls(h, o))
    ),
    announce
  )
}
