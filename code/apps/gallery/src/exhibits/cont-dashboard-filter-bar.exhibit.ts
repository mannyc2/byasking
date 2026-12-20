import "@tutor/ui/dashboard.css"
import type { Filter, FilterBarOptions } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { FilterBar } from "@tutor/ui/dashboard/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"

const ALL = "all"

/** The course picked is a variant, so picking one keeps the sheet as it is. */
const bar = <M>(ctx: RenderContext<M>): FilterBarOptions<M> => {
  const course = variantValue(ctx.variants, "course", ALL)
  const go = (picked: string) => ctx.onSync({ variants: { ...ctx.variants, course: picked } })
  const filters: ReadonlyArray<Filter<M>> = [
    {
      key: "course",
      label: "Course",
      value: course,
      all: ALL,
      choices: [
        { value: ALL, label: "All" },
        { value: "meno", label: "Plato's Meno" },
        { value: "effect", label: "Effect 4" }
      ],
      onPick: (picked) => go(picked)
    },
    {
      key: "agent",
      label: "Agent",
      value: ALL,
      all: ALL,
      choices: [
        { value: ALL, label: "Every agent" },
        { value: "claude_code", label: "Claude Code" },
        { value: "claude_ai", label: "Claude" },
        { value: "cursor", label: "Cursor" },
        { value: "chatgpt", label: "ChatGPT" }
      ],
      onPick: () => go(course)
    }
  ]
  return {
    key: `filters:${ctx.instance}`,
    label: "Filter your history",
    layout: variantValue(ctx.variants, "layout", "row") === "sheet" ? "sheet" : "row",
    filters,
    onClear: go(ALL),
    sheet: { open: ctx.state === "open", onToggle: (open) => ctx.onSync({ state: open ? "open" : "shut" }) }
  }
}

export const filterBarExhibit = defineExhibit({
  id: "filter-bar",
  title: "FilterBar",
  group: "Components",
  kind: "component",
  summary: "Narrowing a long list. Clear shows only while a filter is on.",
  code: ['FilterBar(h, { key, label: "Filter your history", layout: "sheet", filters, onClear, sheet })'],
  variants: [
    {
      key: "layout",
      label: "Layout",
      defaultValue: "row",
      options: [
        { value: "row", label: "Side by side" },
        { value: "sheet", label: "Behind a button" }
      ]
    },
    {
      key: "course",
      label: "Course",
      defaultValue: ALL,
      options: [
        { value: ALL, label: "None on" },
        { value: "meno", label: "Plato's Meno" },
        { value: "effect", label: "Effect 4" }
      ]
    }
  ],
  states: [
    { id: "shut", label: "As it sits", description: "Clear filters shows only while one is on." },
    { id: "open", label: "Sheet open", description: "Behind a button, the filters open in a sheet." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "tablet",
  coversPage: true,
  renderWeb: (h, ctx) => FilterBar(h, bar(ctx)),
  renderNative: (h, ctx) => IosUi.FilterBar(h, bar(ctx))
})
