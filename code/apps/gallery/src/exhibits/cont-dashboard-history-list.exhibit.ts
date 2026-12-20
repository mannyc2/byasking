import "@tutor/ui/dashboard.css"
import type { HistoryListOptions, HistoryState } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { HistoryList } from "@tutor/ui/dashboard/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"
import { checkControls } from "./cont-dashboard-evidence-list.exhibit.ts"
import { historyEntries } from "./cont-dashboard-samples.exhibit.ts"

const stateOf = (state: string): HistoryState => {
  switch (state) {
    case "loading":
      return { _tag: "Loading" }
    case "empty":
      return { _tag: "Empty", filtered: false }
    case "filtered":
      return { _tag: "Empty", filtered: true }
    case "more":
      return { _tag: "LoadingMore", entries: historyEntries }
    default:
      return { _tag: "Ready", entries: historyEntries }
  }
}

const history = <M>(ctx: RenderContext<M>): HistoryListOptions<M> => ({
  ...checkControls(ctx, "ready"),
  label: "Your history",
  state: stateOf(ctx.state),
  more: { count: 20, onMore: ctx.onSync({ state: "more" }) },
  onClearFilters: ctx.onSync({ state: "ready" })
})

export const historyListExhibit = defineExhibit({
  id: "history-list",
  title: "HistoryList",
  group: "Components",
  kind: "component",
  summary: "Every check and session, a day at a time and newest first. A check looks as it does on its skill's page.",
  code: [
    "HistoryList(h, { key, label, now, state, more, onClearFilters, menuOpen, onMenu, onPick, detailsOpen, onDetails })"
  ],
  variants: [],
  states: [
    { id: "ready", label: "A few days", description: "Each day under its heading. Sessions have Replay." },
    { id: "details", label: "An answer open", description: "The same details as on a skill's page." },
    { id: "more", label: "Loading more", description: "What's here stays while the next page comes." },
    { id: "loading", label: "Loading", description: "Rows in the list's own shape." },
    { id: "empty", label: "Nothing yet", description: "Says what will show here." },
    { id: "filtered", label: "Filtered out", description: "The filters hide everything, so it offers to clear them." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "tablet",
  coversPage: true,
  renderWeb: (h, ctx) => HistoryList(h, history(ctx)),
  renderNative: (h, ctx) => IosUi.HistoryList(h, history(ctx))
})
