import * as Ios from "@tutor/design-system/native"
import type { BandOptions, NoticeOptions } from "@tutor/design-system/options"
import { Band, Notice, Stack } from "@tutor/design-system/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"

interface Shown<M> {
  readonly band: BandOptions<M>
  readonly notice: NoticeOptions<M>
}

const shown = <M>(ctx: RenderContext<M>): Shown<M> => {
  const next = (state: string) => ctx.onSync({ state })
  switch (ctx.state) {
    case "replay":
      return {
        band: { text: "Replaying step 3", action: { label: "Back to now", onPress: next("offline") } },
        notice: {
          text: "This link goes to another site",
          detail: "plato.example.org isn't part of the tutor.",
          action: { label: "Open it", onPress: next("offline") }
        }
      }
    case "offline":
      return {
        band: { text: "You're offline. Your answers will send when you're back." },
        notice: { text: "Your account will be deleted on 30 January 2027" }
      }
    default:
      return {
        band: {
          text: "This session is open on another device",
          action: { label: "Continue here", emphasis: "primary", onPress: next("replay") },
          onClose: next("replay")
        },
        notice: {
          text: "This key is shown only once",
          detail: "Save it now. If you lose it, make a new one.",
          action: { label: "Copy key", onPress: next("replay") }
        }
      }
  }
}

export const noticeExhibit = defineExhibit({
  id: "notice",
  title: "Band and Notice",
  group: "Primitives",
  kind: "primitive",
  summary: "A band is one line across a session, so it never needs a modal. A notice sets words apart in a page.",
  code: [
    'Band(h, { text: "Replaying step 3", action: { label: "Back to now", onPress } })',
    'Notice(h, { text: "This key is shown only once", detail: "Save it now." })'
  ],
  variants: [],
  states: [
    { id: "lease", label: "Another device", description: "The band carries the view's one primary action." },
    { id: "replay", label: "Replay", description: "A way back, and nothing to close." },
    { id: "offline", label: "Words alone", description: "Neither needs an action." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "tablet",
  renderWeb: (h, ctx) => {
    const { band, notice } = shown(ctx)
    return Stack(h, { gap: 6 }).children(Band(h, band), Notice(h, notice))
  },
  renderNative: (h, ctx) => {
    const { band, notice } = shown(ctx)
    return Ios.Stack(h, { gap: 6 }).children(Ios.Band(h, band), Ios.Notice(h, notice))
  }
})
