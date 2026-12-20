/** What the session says about itself: a replay, a wait, and who has it. */
import type { LeaseNoticeOptions, ReplayBannerOptions, TutorWaitingOptions } from "@tutor/ui/session-stage/logic"
import * as Ios from "@tutor/ui/session-stage/native"
import { LeaseNotice, ReplayBanner, TutorWaiting } from "@tutor/ui/session-stage/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"
import { SESSION_SURFACES } from "./cont-session-samples.exhibit.ts"

const replaySample = <M>(ctx: RenderContext<M>): ReplayBannerOptions<M> => ({
  current: ctx.state === "first" ? 0 : 1,
  count: 5,
  onReturn: ctx.onSync({})
})

export const replayBannerExhibit = defineExhibit({
  id: "replay-banner",
  title: "Replay banner",
  group: "Session",
  kind: "component",
  summary: "Says that an earlier beat is on the stage, and goes back to the one the lesson is at.",
  code: ["ReplayBanner(h, { current: 1, count: 5, onReturn })"],
  variants: [],
  states: [
    { id: "second", label: "Second beat", description: "Counted as people count, from one." },
    { id: "first", label: "First beat", description: "The start of the lesson." }
  ],
  surfaces: SESSION_SURFACES,
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => ReplayBanner(h, replaySample(ctx)),
  renderNative: (h, ctx) => Ios.ReplayBanner(h, replaySample(ctx))
})

const waitingSample = <M>(ctx: RenderContext<M>): TutorWaitingOptions<M> => {
  const agent = variantValue(ctx.variants, "agent", "claude_code") === "web" ? "web" : "claude_code"
  const onPress = ctx.onSync({ state: "waiting" })
  switch (ctx.state) {
    case "slow":
      return { agent, wait: "slow" }
    case "lost":
      return { agent, wait: "lost", action: { does: "retry", onPress } }
    case "gone":
      return { agent, wait: "lost", action: { does: "reopen", onPress } }
    default:
      return { agent, wait: "waiting" }
  }
}

export const tutorWaitingExhibit = defineExhibit({
  id: "tutor-waiting",
  title: "Tutor waiting",
  group: "Session",
  kind: "component",
  summary: "Who is thinking, in the caption's place, from the learner's answer until the tutor's next words.",
  code: ['TutorWaiting(h, { agent: "claude_code", wait: "slow" })'],
  variants: [
    {
      key: "agent",
      label: "Agent",
      defaultValue: "claude_code",
      options: [
        { value: "claude_code", label: "Claude Code" },
        { value: "web", label: "Web tutor" }
      ]
    }
  ],
  states: [
    { id: "waiting", label: "Waiting", description: "The ink dot pulses beside the words." },
    { id: "slow", label: "Slow", description: "It says that this one takes longer." },
    { id: "lost", label: "Lost", description: "The answer is safe, and can be sent again." },
    { id: "gone", label: "Agent gone", description: "The session has to be opened again." }
  ],
  surfaces: SESSION_SURFACES,
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => TutorWaiting(h, waitingSample(ctx)),
  renderNative: (h, ctx) => Ios.TutorWaiting(h, waitingSample(ctx))
})

const leaseSample = <M>(ctx: RenderContext<M>): LeaseNoticeOptions<M> => ({
  holder:
    ctx.state === "other-device"
      ? { agent: "claude_ai", where: "other-device" }
      : { agent: "claude_code", where: "other-agent" },
  onWatch: ctx.onSync({}),
  onTakeOver: ctx.onSync({})
})

export const leaseNoticeExhibit = defineExhibit({
  id: "lease-notice",
  title: "Lease notice",
  group: "Session",
  kind: "component",
  summary: "Only one place teaches at a time. It says which, and the learner can watch or go on here.",
  code: ['LeaseNotice(h, { holder: { agent: "claude_code", where: "other-agent" }, onWatch, onTakeOver })'],
  variants: [],
  states: [
    { id: "other-agent", label: "Another agent", description: "Taking over stops it there." },
    { id: "other-device", label: "Another device", description: "The same agent goes on here." }
  ],
  surfaces: SESSION_SURFACES,
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => LeaseNotice(h, leaseSample(ctx)),
  renderNative: (h, ctx) => Ios.LeaseNotice(h, leaseSample(ctx))
})
