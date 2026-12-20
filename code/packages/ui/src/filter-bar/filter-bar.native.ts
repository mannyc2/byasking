import type { Native } from "@effect/ui-native"
import { Announce, ChoiceGroup, Pressable, Row, Sheet, Span, Stack } from "@tutor/design-system/native"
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

/** iOS has no select of its own: a few choices are the system's segments, and more are a list to pick from. */
const control = <M>(h: Native.Tags<M>, o: FilterBarOptions<M>, filter: Filter<M>) =>
  ChoiceGroup(h, { ...filterField(o, filter), layout: filterControl(filter) === "choice" ? "segmented" : "list" })

const controls = <M>(h: Native.Tags<M>, o: FilterBarOptions<M>) =>
  o.filters.map((filter) => h.view.key(filter.key).children(control(h, o, filter)))

/** Stacked, a filter a line. On a phone, one button opens them in a sheet, with how many are on beside it. */
export const FilterBar = <M>(h: Native.Tags<M>, o: FilterBarOptions<M>) => {
  const clear = clearFilters(o)
  const announce = Announce(h, { text: filterSummary(o.filters) })
  if (!usesSheet(o) || o.sheet === undefined) {
    return Stack(h, { gap: 4 })
      .props({ role: "group", accessibilityLabel: o.label })
      .children(controls(h, o), clear !== undefined && Row(h).children(Pressable(h, clear)), announce)
  }
  const count = filterCount(o.filters)
  return Row(h, { gap: 3, wrap: true }).children(
    Pressable(h, filterSheetButton(o)),
    count !== undefined && Span(h, { role: "small", tone: "quiet", nowrap: true }).children(count),
    clear !== undefined && Pressable(h, clear),
    Sheet(
      h,
      { key: `${o.key}:sheet`, open: o.sheet.open, title: o.label, onClose: o.sheet.onToggle(false) },
      Stack(h, { gap: 5 }).children(controls(h, o))
    ),
    announce
  )
}
