import * as Ios from "@tutor/design-system/native"
import { Tabs } from "@tutor/design-system/web"
import { axis, defineExhibit, type Sync } from "../core/define.ts"
import { composed } from "../core/draw.ts"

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

export const tabsExhibit = defineExhibit({
  id: "tabs",
  title: "Tabs",
  group: "Primitives",
  summary: "A few views that share a place. Arrow keys move between them, and iOS uses its own control.",
  code: ['Tabs(h, { key, label: "Course", value: "skills", tabs, onPick }, content)'],
  variants: [axis("list", "List", { across: "Across", down: "Down the side" })],
  states: tabs.map(({ label, value }) => ({ id: value, label, description: views[value] })),
  defaultViewport: "phone",
  ...composed(({ draw, Text }, ctx) => {
    const value = ctx.stateIn(["skills", "sources", "history"]) ?? "skills"
    const options = {
      key: ctx.key("course"),
      label: "Course",
      value,
      tabs,
      vertical: ctx.option("list", ["across", "down"]) === "down",
      onPick: ctx.to
    }
    return draw(Tabs<Sync, ViewId>, Ios.Tabs, options, Text().children(views[value]))
  })
})
