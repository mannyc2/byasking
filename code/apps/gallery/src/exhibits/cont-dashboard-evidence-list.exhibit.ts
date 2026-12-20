import "@tutor/ui/dashboard.css"
import type { CheckControls, EvidenceListOptions } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { EvidenceList } from "@tutor/ui/dashboard/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"
import { checks } from "./cont-dashboard-samples.exhibit.ts"
import { now } from "./samples.ts"

/** Which menu and which details are open, as the exhibit's state shows them. Shared with HistoryList's exhibit. */
export const checkControls = <M>(ctx: RenderContext<M>, rest: string): CheckControls<M> => ({
  key: `checks:${ctx.instance}`,
  now,
  menuOpen: ctx.state === "menu" ? "search" : null,
  onMenu: (_, open) => ctx.onSync({ state: open ? "menu" : rest }),
  onPick: (_, action) => ctx.onSync({ state: action === "remove" ? "confirming" : rest }),
  detailsOpen: ctx.state === "details" ? "boy" : null,
  onDetails: (_, open) => ctx.onSync({ state: open ? "details" : rest })
})

const evidence = <M>(ctx: RenderContext<M>): EvidenceListOptions<M> => ({
  ...checkControls(ctx, "checks"),
  label: "Checks of Recollection",
  checks: ctx.state === "empty" ? [] : checks,
  loading: ctx.state === "loading",
  confirming:
    ctx.state === "confirming"
      ? { check: "search", onConfirm: ctx.onSync({ state: "checks" }), onClose: ctx.onSync({ state: "checks" }) }
      : undefined
})

export const evidenceListExhibit = defineExhibit({
  id: "evidence-list",
  title: "EvidenceList",
  group: "Components",
  kind: "component",
  summary: "Every check behind a level: what was asked, the grade that counts, and what the learner changed.",
  code: ["EvidenceList(h, { key, label, now, checks, menuOpen, onMenu, onPick, detailsOpen, onDetails })"],
  variants: [],
  states: [
    {
      id: "checks",
      label: "Checks",
      description: "The learner's own grade is dashed, beside the agent's. A removed one is struck through."
    },
    { id: "details", label: "An answer open", description: "What the learner said, who graded it, and when." },
    { id: "menu", label: "A menu open", description: "Change this grade, or remove it." },
    { id: "confirming", label: "Removing", description: "It can't be undone, so it asks first, in danger." },
    { id: "loading", label: "Loading", description: "Rows in the list's own shape." },
    { id: "empty", label: "No checks yet", description: "Says what will show here." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "tablet",
  coversPage: true,
  renderWeb: (h, ctx) => EvidenceList(h, evidence(ctx)),
  renderNative: (h, ctx) => IosUi.EvidenceList(h, evidence(ctx))
})
