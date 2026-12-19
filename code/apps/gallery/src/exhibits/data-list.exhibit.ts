import type { DataListOptions } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { DataList, Due, LevelMeter } from "@tutor/ui/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"
import { inTime, now, skills } from "./samples.ts"

const list = <M>(ctx: RenderContext<M>): DataListOptions<M> => ({
  label: "Skills",
  compact: variantValue(ctx.variants, "density", "comfortable") === "compact",
  loading: ctx.state === "loading",
  more:
    ctx.state === "ready"
      ? undefined
      : { count: 20, loading: ctx.state === "loading-more", onMore: ctx.onSync({ state: "loading-more" }) }
})

const rows = skills.map(({ detail, due, key, level, title }) => ({
  row: { key, title, detail, href: `#${key}` },
  level: { skill: title, level },
  due: { at: inTime(due), now }
}))

export const dataListExhibit = defineExhibit({
  id: "data-list",
  title: "DataList",
  group: "Components",
  kind: "component",
  summary: "Rows between hairlines. A row can be a link, and what ends it lines up with the rows above and below.",
  code: [
    'DataList(h, { label: "Skills", more }, [{ key, title, detail, href, ends: [LevelMeter(h, { skill, level })] }])'
  ],
  variants: [
    {
      key: "density",
      label: "Row height",
      defaultValue: "comfortable",
      options: [
        { value: "comfortable", label: "Two lines" },
        { value: "compact", label: "One line" }
      ]
    }
  ],
  states: [
    { id: "ready", label: "Ready", description: "All of them are here." },
    { id: "more", label: "More", description: "The rest come when asked for, so the page has an end." },
    { id: "loading-more", label: "Loading more", description: "What's here stays." },
    { id: "loading", label: "Loading", description: "Holds the space of three rows, and stays still." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "tablet",
  renderWeb: (h, ctx) =>
    DataList(
      h,
      list(ctx),
      rows.map(({ due, level, row }) => ({
        ...row,
        ends: [LevelMeter(h, level), Due(h, due)]
      }))
    ),
  renderNative: (h, ctx) =>
    IosUi.DataList(
      h,
      list(ctx),
      rows.map(({ due, level, row }) => ({
        ...row,
        ends: [IosUi.LevelMeter(h, level), IosUi.Due(h, due)]
      }))
    )
})
