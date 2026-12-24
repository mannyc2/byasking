import type { LiveStatusOptions } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { LiveStatus } from "@tutor/ui/dashboard/web"
import { type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"

const live = (ctx: Ctx): LiveStatusOptions<Sync> => {
  if (ctx.state === "connecting") return { state: "connecting" }
  if (ctx.state === "offline") return { state: "offline", onRetry: ctx.to("retrying") }
  if (ctx.state === "retrying") return { state: "offline", onRetry: ctx.to("live"), retrying: true }
  return { state: "live" }
}

export const liveStatusExhibit = defineExhibit({
  id: "live-status",
  title: "LiveStatus",
  group: "Components",
  summary: "Whether the page follows what happens elsewhere, such as an agent grading a check.",
  code: ['LiveStatus(h, { state: "offline", onRetry })'],
  states: {
    live: ["Live", "Changes show as they happen."],
    connecting: ["Connecting", "While it finds the tutor."],
    offline: ["Offline", "Said in words with an icon, and Try again beside it."],
    retrying: ["Trying again", "The button waits, so it can't be pressed twice."]
  },
  mcp: false,
  defaultViewport: "phone",
  ...drawn(LiveStatus<Sync>, IosUi.LiveStatus, live)
})
