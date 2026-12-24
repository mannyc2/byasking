import "@tutor/ui/dashboard.css"
import type { CheckControls } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { EvidenceList } from "@tutor/ui/dashboard/web"
import { type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"
import { checks } from "./cont-dashboard-samples.ts"
import { now } from "./samples.ts"

/** Which menu and which details are open, as the exhibit's state shows them. Shared with HistoryList's exhibit. */
export const checkControls = (ctx: Ctx, rest: string): CheckControls<Sync> => ({
  key: ctx.key("checks"),
  now,
  menuOpen: ctx.state === "menu" ? "search" : null,
  onMenu: (_, open) => ctx.to(open ? "menu" : rest),
  onPick: (_, action) => ctx.to(action === "remove" ? "confirming" : rest),
  detailsOpen: ctx.state === "details" ? "boy" : null,
  onDetails: (_, open) => ctx.to(open ? "details" : rest)
})

export const evidenceListExhibit = defineExhibit({
  id: "evidence-list",
  title: "EvidenceList",
  group: "Components",
  summary: "Every check behind a level: what was asked, the grade that counts, and what the learner changed.",
  code: ["EvidenceList(h, { key, label, now, checks, menuOpen, onMenu, onPick, detailsOpen, onDetails })"],
  states: {
    checks: ["Checks", "The learner's own grade is dashed, beside the agent's. A removed one is struck through."],
    details: ["An answer open", "What the learner said, who graded it, and when."],
    menu: ["A menu open", "Change this grade, or remove it."],
    confirming: ["Removing", "It can't be undone, so it asks first, in danger."],
    loading: ["Loading", "Rows in the list's own shape."],
    empty: ["No checks yet", "Says what will show here."]
  },
  mcp: false,
  defaultViewport: "tablet",
  coversPage: true,
  ...drawn(EvidenceList<Sync>, IosUi.EvidenceList, (ctx) => ({
    ...checkControls(ctx, "checks"),
    label: "Checks of Recollection",
    checks: ctx.state === "empty" ? [] : checks,
    loading: ctx.state === "loading",
    confirming:
      ctx.state === "confirming"
        ? { check: "search", onConfirm: ctx.to("checks"), onClose: ctx.to("checks") }
        : undefined
  }))
})
