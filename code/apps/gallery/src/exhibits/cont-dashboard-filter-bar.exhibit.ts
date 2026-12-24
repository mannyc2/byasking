import "@tutor/ui/dashboard.css"
import type { Filter, FilterBarOptions } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { FilterBar } from "@tutor/ui/dashboard/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"

const ALL = "all"

/** The course picked is a variant, so picking one keeps the sheet as it is. */
const bar = (ctx: Ctx, layout: "row" | "sheet"): FilterBarOptions<Sync> => {
  const course = ctx.variants["course"] ?? ALL
  const go = (picked: string) => ctx.pick("course", picked)
  const filters: ReadonlyArray<Filter<Sync>> = [
    {
      key: "course",
      label: "Course",
      value: course,
      all: ALL,
      choices: [
        { value: ALL, label: "All courses" },
        { value: "meno", label: "Plato's Meno" },
        { value: "effect", label: "Effect 4" }
      ],
      onPick: go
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
    key: ctx.key("filters"),
    label: "Filter your history",
    layout,
    filters,
    onClear: go(ALL),
    sheet: { open: ctx.state === "open", onToggle: (open) => ctx.to(open ? "open" : "shut") }
  }
}

export const filterBarExhibit = defineExhibit({
  id: "filter-bar",
  title: "FilterBar",
  group: "Components",
  summary: "Narrowing a long list. On the web each filter is a small menu, tinted while it hides anything.",
  code: ['FilterBar(h, { key, label: "Filter your history", filters, onClear })'],
  variants: [axis("course", "Course", { [ALL]: "None on", meno: "Plato's Meno", effect: "Effect 4" })],
  states: {
    shut: ["As it sits", "Clear filters shows only while one is on."],
    open: ["Sheet open", "On iOS, the filters open in a sheet from one button."]
  },
  mcp: false,
  defaultViewport: "tablet",
  coversPage: true,
  renderWeb: (h, ctx) => FilterBar(h, bar(ctx, "row")),
  renderNative: (h, ctx) => IosUi.FilterBar(h, bar(ctx, "sheet"))
})
