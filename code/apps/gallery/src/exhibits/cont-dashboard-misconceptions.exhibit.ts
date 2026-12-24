import "@tutor/ui/dashboard.css"
import * as IosUi from "@tutor/ui/dashboard/native"
import { Misconceptions } from "@tutor/ui/dashboard/web"
import { defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"
import { misconceptions } from "./cont-dashboard-samples.ts"
import { now } from "./samples.ts"

export const misconceptionsExhibit = defineExhibit({
  id: "misconceptions",
  title: "Misconceptions",
  group: "Components",
  summary: "Ideas that tripped the learner up. Struck through while they still come up, and cleared with agree.",
  code: ["Misconceptions(h, { key, label, now, items, detailsOpen, onDetails, menuOpen, onMenu, onPick })"],
  states: {
    both: ["One of each", "When each was last seen, in its own place."],
    details: ["Where it came up", "The learner's own words, with where they're from."],
    menu: ["A menu open", "The tutor noticed it, so the menu offers why."],
    empty: ["None", "Says what will show here."]
  },
  mcp: false,
  defaultViewport: "tablet",
  coversPage: true,
  ...drawn(Misconceptions<Sync>, IosUi.Misconceptions, (ctx) => ({
    key: ctx.key("ideas"),
    label: "Misconceptions in Recollection",
    now,
    items: ctx.state === "empty" ? [] : misconceptions,
    detailsOpen: ctx.state === "details" ? "belief" : null,
    onDetails: (_, open) => ctx.to(open ? "details" : "both"),
    menuOpen: ctx.state === "menu" ? "belief" : null,
    onMenu: (_, open) => ctx.to(open ? "menu" : "both"),
    onPick: () => ctx.to("both")
  }))
})
