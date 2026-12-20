import type { OpenTui } from "@effect/ui-opentui"
import { ChoiceGroup, Pressable, Row, Sheet, Stack, Text } from "@tutor/design-system/tui"
import {
  clearFilters,
  type Filter,
  type FilterBarOptions,
  filterControl,
  filterCount,
  filterField,
  filterSheetButton,
  usesSheet
} from "./filter-bar.logic.ts"

/** A few choices sit on one line, and more are a list to pick from. */
const control = <M>(h: OpenTui.Tags<M>, o: FilterBarOptions<M>, filter: Filter<M>) =>
  ChoiceGroup(h, { ...filterField(o, filter), layout: filterControl(filter) === "choice" ? "segmented" : "list" })

const controls = <M>(h: OpenTui.Tags<M>, o: FilterBarOptions<M>) =>
  o.filters.map((filter) => h.box.key(filter.key).children(control(h, o, filter)))

/** Side by side while there's room. Where there's little, one button opens them, with how many are on beside it. */
export const FilterBar = <M>(h: OpenTui.Tags<M>, o: FilterBarOptions<M>) => {
  const clear = clearFilters(o)
  if (!usesSheet(o) || o.sheet === undefined) {
    return Stack(h)
      .attr("aria-label", o.label)
      .children(
        Row(h, { gap: 6, align: "start", wrap: true }).children(controls(h, o)),
        clear !== undefined && Pressable(h, clear)
      )
  }
  const count = filterCount(o.filters)
  return Row(h, { gap: 3, wrap: true }).children(
    Pressable(h, filterSheetButton(o)),
    count !== undefined && Text(h, { tone: "quiet", nowrap: true }).children(count),
    clear !== undefined && Pressable(h, clear),
    Sheet(
      h,
      { key: `${o.key}:sheet`, open: o.sheet.open, title: o.label, onClose: o.sheet.onToggle(false) },
      Stack(h, { gap: 4 }).children(controls(h, o))
    )
  )
}
