import type { Kit } from "../kit/kit.ts"
import {
  clearFilters,
  type FilterBarOptions,
  filterControl,
  filterCount,
  filterField,
  filterSheetButton,
  filterSummary,
  usesSheet
} from "./filter-bar.logic.ts"

/**
 * For a phone and a terminal, which have no select: a few choices are segments, and more are a list to pick from. Where
 * there's little room, one button opens them in a sheet, with how many are on beside it.
 */
export const FilterBar = <M>(Ui: Kit<M>, o: FilterBarOptions<M>) => {
  const tui = Ui.surface === "tui"
  const clear = clearFilters(o)
  const clearButton = clear !== undefined && Ui.Pressable(clear)
  const announce = Ui.Announce({ text: filterSummary(o.filters) })
  const controls = o.filters.map((filter) =>
    Ui.Block({})
      .key(filter.key)
      .children(
        Ui.ChoiceGroup({
          ...filterField(o, filter),
          layout: filterControl(filter) === "choice" ? "segmented" : "list"
        })
      )
  )
  if (!usesSheet(o) || o.sheet === undefined) {
    return Ui.named(Ui.Stack({ gap: tui ? 0 : 4 }), "group", o.label).children(
      tui ? Ui.Row({ gap: 6, align: "start", wrap: true }).children(controls) : controls,
      clearButton !== false && Ui.Row().children(clearButton),
      announce
    )
  }
  const count = filterCount(o.filters)
  return Ui.Row({ gap: 3, wrap: true }).children(
    Ui.Pressable(filterSheetButton(o)),
    count !== undefined && Ui.Span({ role: "small", tone: "quiet", nowrap: true }).children(count),
    clearButton,
    Ui.Sheet(
      { key: `${o.key}:sheet`, open: o.sheet.open, title: o.label, onClose: o.sheet.onToggle(false) },
      Ui.Stack({ gap: 5 }).children(controls)
    ),
    announce
  )
}
