import * as Ios from "@tutor/design-system/native"
import type { BandOptions, NoticeOptions } from "@tutor/design-system/options"
import { Band, Notice } from "@tutor/design-system/web"
import { type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { composed } from "../core/draw.ts"

interface Shown {
  readonly band: BandOptions<Sync>
  readonly notice: NoticeOptions<Sync>
}

const shown = (ctx: Ctx): Shown => {
  switch (ctx.state) {
    case "replay":
      return {
        band: { text: "Replaying step 3", action: { label: "Back to now", onPress: ctx.to("offline") } },
        notice: {
          text: "This link goes to another site",
          detail: "plato.example.org isn't part of the tutor.",
          action: { label: "Open it", onPress: ctx.to("offline") }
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
          action: { label: "Continue here", emphasis: "primary", onPress: ctx.to("replay") },
          onClose: ctx.to("replay")
        },
        notice: {
          text: "This key is shown only once",
          detail: "Save it now. If you lose it, make a new one.",
          action: { label: "Copy key", onPress: ctx.to("replay") }
        }
      }
  }
}

export const noticeExhibit = defineExhibit({
  id: "notice",
  title: "Band and Notice",
  group: "Primitives",
  summary: "A band is one line across a session, so it never needs a modal. A notice sets words apart in a page.",
  code: [
    'Band(h, { text: "Replaying step 3", action: { label: "Back to now", onPress } })',
    'Notice(h, { text: "This key is shown only once", detail: "Save it now." })'
  ],
  states: {
    lease: ["Another device", "The band carries the view's one primary action."],
    replay: ["Replay", "A way back, and nothing to close."],
    offline: ["Words alone", "Neither needs an action."]
  },
  defaultViewport: "tablet",
  ...composed(({ draw, Stack }, ctx) => {
    const { band, notice } = shown(ctx)
    return Stack({ gap: 6 }).children(draw(Band<Sync>, Ios.Band, band), draw(Notice<Sync>, Ios.Notice, notice))
  })
})
