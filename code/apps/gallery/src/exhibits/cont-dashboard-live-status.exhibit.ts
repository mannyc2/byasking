import type { LiveStatusOptions } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { LiveStatus } from "@tutor/ui/dashboard/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"

const live = <M>(ctx: RenderContext<M>): LiveStatusOptions<M> => {
  switch (ctx.state) {
    case "connecting":
      return { state: "connecting" }
    case "offline":
      return { state: "offline", onRetry: ctx.onSync({ state: "retrying" }) }
    case "retrying":
      return { state: "offline", onRetry: ctx.onSync({ state: "live" }), retrying: true }
    default:
      return { state: "live" }
  }
}

export const liveStatusExhibit = defineExhibit({
  id: "live-status",
  title: "LiveStatus",
  group: "Components",
  kind: "component",
  summary: "Whether the page follows what happens elsewhere, such as an agent grading a check.",
  code: ['LiveStatus(h, { state: "offline", onRetry })'],
  variants: [],
  states: [
    { id: "live", label: "Live", description: "The dot in ink. Changes show as they happen." },
    { id: "connecting", label: "Connecting", description: "A hollow dot while it finds the tutor." },
    { id: "offline", label: "Offline", description: "Said in words with an icon, and Try again beside it." },
    { id: "retrying", label: "Trying again", description: "The button waits, so it can't be pressed twice." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "phone",
  renderWeb: (h, ctx) => LiveStatus(h, live(ctx)),
  renderNative: (h, ctx) => IosUi.LiveStatus(h, live(ctx))
})
