import "@tutor/ui/dashboard.css"
import type { MisconceptionsOptions } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { Misconceptions } from "@tutor/ui/dashboard/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"
import { misconceptions } from "./cont-dashboard-samples.exhibit.ts"
import { now } from "./samples.ts"

const list = <M>(ctx: RenderContext<M>): MisconceptionsOptions<M> => ({
  key: `ideas:${ctx.instance}`,
  label: "Misconceptions in Recollection",
  now,
  items: ctx.state === "empty" ? [] : misconceptions,
  detailsOpen: ctx.state === "details" ? "belief" : null,
  onDetails: (_, open) => ctx.onSync({ state: open ? "details" : "both" }),
  menuOpen: ctx.state === "menu" ? "belief" : null,
  onMenu: (_, open) => ctx.onSync({ state: open ? "menu" : "both" }),
  onPick: () => ctx.onSync({ state: "both" })
})

export const misconceptionsExhibit = defineExhibit({
  id: "misconceptions",
  title: "Misconceptions",
  group: "Components",
  kind: "component",
  summary: "Ideas that tripped the learner up. Struck through while they still come up, and cleared with agree.",
  code: ["Misconceptions(h, { key, label, now, items, detailsOpen, onDetails, menuOpen, onMenu, onPick })"],
  variants: [],
  states: [
    { id: "both", label: "One of each", description: "When each was last seen, in its own place." },
    { id: "details", label: "Where it came up", description: "The learner's own words, with where they're from." },
    { id: "menu", label: "A menu open", description: "The tutor noticed it, so the menu offers why." },
    { id: "empty", label: "None", description: "Says what will show here." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "tablet",
  coversPage: true,
  renderWeb: (h, ctx) => Misconceptions(h, list(ctx)),
  renderNative: (h, ctx) => IosUi.Misconceptions(h, list(ctx))
})
