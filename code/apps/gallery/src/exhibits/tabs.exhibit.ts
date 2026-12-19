import * as Ios from "@tutor/design-system/native"
import { Tabs, Text } from "@tutor/design-system/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"

const views = {
  skills: "Four skills, and two of them are due this week.",
  sources: "Plato's Meno, in two translations.",
  history: "Fourteen sessions since October."
}
type ViewId = keyof typeof views

const tabs: ReadonlyArray<{ readonly value: ViewId; readonly label: string }> = [
  { value: "skills", label: "Skills" },
  { value: "sources", label: "Sources" },
  { value: "history", label: "History" }
]

const options = <M>(ctx: RenderContext<M>) => ({
  key: `course:${ctx.instance}`,
  label: "Course",
  value: tabs.find(({ value }) => value === ctx.state)?.value ?? "skills",
  tabs,
  vertical: variantValue(ctx.variants, "list", "across") === "down",
  onPick: (value: ViewId) => ctx.onSync({ state: value })
})

export const tabsExhibit = defineExhibit({
  id: "tabs",
  title: "Tabs",
  group: "Primitives",
  kind: "primitive",
  summary: "A few views that share a place. Arrow keys move between them, and iOS uses its own control.",
  code: ['Tabs(h, { key, label: "Course", value: "skills", tabs, onPick }, content)'],
  variants: [
    {
      key: "list",
      label: "List",
      defaultValue: "across",
      options: [
        { value: "across", label: "Across" },
        { value: "down", label: "Down the side" }
      ]
    }
  ],
  states: tabs.map(({ label, value }) => ({ id: value, label, description: views[value] })),
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "phone",
  renderWeb: (h, ctx) => {
    const o = options(ctx)
    return Tabs(h, o, Text(h).children(views[o.value]))
  },
  renderNative: (h, ctx) => {
    const o = options(ctx)
    return Ios.Tabs(h, o, Ios.Text(h).children(views[o.value]))
  }
})
