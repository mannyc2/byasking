/** Narrowing a long list, with the filters kept in the page's address. */
import type { ChoiceGroupOptions, PressableOptions, SelectFieldOptions } from "@tutor/design-system/options"
import { counted } from "../words.logic.ts"

export interface FilterChoice {
  readonly value: string
  readonly label: string
}

export interface Filter<M> {
  /** Stable, and unique in the bar. */
  readonly key: string
  /** What it narrows by: "Course". */
  readonly label: string
  readonly value: string
  /** The value that leaves the list whole: "all". */
  readonly all: string
  readonly choices: ReadonlyArray<FilterChoice>
  readonly onPick: (value: string) => M
}

export interface FilterBarOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** What's being filtered, for screen readers: "Filter your history". */
  readonly label: string
  /**
   * `row` sets the filters side by side. `sheet` puts them behind one button, for a small screen. On the web a filter is
   * the browser's own menu, small enough that they always sit side by side.
   */
  readonly layout?: "row" | "sheet"
  readonly filters: ReadonlyArray<Filter<M>>
  readonly onClear: M
  /** The sheet, which the page owns. Without it, `sheet` draws a row. */
  readonly sheet?: { readonly open: boolean; readonly onToggle: (open: boolean) => M } | undefined
}

/** A few short choices fit side by side. More of them, or longer ones such as courses' names, are a list. */
const SIDE_BY_SIDE = 4
const SHORT = 14

export const filterControl = ({ choices }: Pick<Filter<unknown>, "choices">): "choice" | "list" =>
  choices.length <= SIDE_BY_SIDE && choices.every(({ label }) => label.length <= SHORT) ? "choice" : "list"

const activeFilters = <M>(filters: ReadonlyArray<Filter<M>>): ReadonlyArray<Filter<M>> =>
  filters.filter((filter) => filter.value !== filter.all)

/** How many are on, beside the button that opens them: "2 on". */
export const filterCount = <M>(filters: ReadonlyArray<Filter<M>>): string | undefined => {
  const on = activeFilters(filters).length
  return on === 0 ? undefined : `${on} on`
}

/** Said when the filters change: "2 filters on", or "No filters on". */
export const filterSummary = <M>(filters: ReadonlyArray<Filter<M>>): string => {
  const on = activeFilters(filters).length
  return on === 0 ? "No filters on" : `${counted(on, "filter")} on`
}

/** Shown only while a filter is on, since with none there's nothing to clear. */
export const clearFilters = <M>(o: Pick<FilterBarOptions<M>, "filters" | "onClear">): PressableOptions<M> | undefined =>
  activeFilters(o.filters).length === 0
    ? undefined
    : { label: "Clear filters", emphasis: "bare", size: "small", onPress: o.onClear }

/** The same filter as either field. */
export const filterField = <M>(
  bar: Pick<FilterBarOptions<M>, "key">,
  filter: Filter<M>
): ChoiceGroupOptions<M, string> & SelectFieldOptions<M, string> => ({
  key: `${bar.key}:${filter.key}`,
  label: filter.label,
  value: filter.value,
  choices: filter.choices,
  onPick: filter.onPick
})

/** The button that opens the sheet. The count of filters on sits beside it, in its own place. */
export const filterSheetButton = <M>(o: FilterBarOptions<M>): PressableOptions<M> => ({
  label: "Filters",
  icon: "settings",
  ...(o.sheet === undefined ? {} : { onPress: o.sheet.onToggle(true) })
})

export const usesSheet = <M>(o: Pick<FilterBarOptions<M>, "layout" | "sheet">): boolean =>
  o.layout === "sheet" && o.sheet !== undefined
