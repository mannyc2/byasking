import "@tutor/ui/dashboard.css"
import type { HistoryState } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { HistoryList } from "@tutor/ui/dashboard/web"
import { defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"
import { pastSessions } from "./cont-dashboard-samples.ts"
import { now } from "./samples.ts"

const states: Readonly<Record<string, HistoryState>> = {
  loading: { _tag: "Loading" },
  empty: { _tag: "Empty", filtered: false },
  filtered: { _tag: "Empty", filtered: true },
  more: { _tag: "LoadingMore", sessions: pastSessions }
}

export const historyListExhibit = defineExhibit({
  id: "history-list",
  title: "HistoryList",
  group: "Components",
  summary: "Every session, a day at a time and newest first, with how each skill in it went. A skill opens its page.",
  code: ["HistoryList(h, { label, now, state, more, onClearFilters })"],
  states: {
    ready: ["A few days", "A card for each session. One where nothing was checked is only its first line."],
    more: ["Loading more", "What's here stays while the next page comes."],
    loading: ["Loading", "Rows in the list's own shape."],
    empty: ["Nothing yet", "Says what will show here."],
    filtered: ["Filtered out", "The filters hide everything, so it offers to clear them."]
  },
  mcp: false,
  defaultViewport: "tablet",
  coversPage: true,
  ...drawn(HistoryList<Sync>, IosUi.HistoryList, (ctx) => ({
    label: "Your history",
    now,
    state: states[ctx.state] ?? { _tag: "Ready", sessions: pastSessions },
    more: { count: 20, onMore: ctx.to("more") },
    onClearFilters: ctx.to("ready")
  }))
})
