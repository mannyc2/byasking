/** What the session says about itself: a replay, a wait, and who has it. */
import type { TutorWaitingOptions } from "@tutor/ui/session-stage/logic"
import * as Ios from "@tutor/ui/session-stage/native"
import { LeaseNotice, ReplayBanner, TutorWaiting } from "@tutor/ui/session-stage/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"

export const replayBannerExhibit = defineExhibit({
  id: "replay-banner",
  title: "Replay banner",
  group: "Session",
  summary: "Says that an earlier beat is on the stage, and goes back to the one the lesson is at.",
  code: ["ReplayBanner(h, { current: 1, count: 5, onReturn })"],
  states: {
    second: ["Second beat", "Counted as people count, from one."],
    first: ["First beat", "The start of the lesson."]
  },
  defaultViewport: "desktop",
  ...drawn(ReplayBanner<Sync>, Ios.ReplayBanner, (ctx) => ({
    current: ctx.state === "first" ? 0 : 1,
    count: 5,
    onReturn: ctx.stay
  }))
})

const waitingSample = (ctx: Ctx): TutorWaitingOptions<Sync> => {
  const agent = ctx.option("agent", ["claude_code", "web"])
  const onPress = ctx.to("waiting")
  if (ctx.state === "slow") return { agent, wait: "slow" }
  if (ctx.state === "lost") return { agent, wait: "lost", action: { does: "retry", onPress } }
  if (ctx.state === "gone") return { agent, wait: "lost", action: { does: "reopen", onPress } }
  return { agent, wait: "waiting" }
}

export const tutorWaitingExhibit = defineExhibit({
  id: "tutor-waiting",
  title: "Tutor waiting",
  group: "Session",
  summary: "Who is thinking, in the caption's place, from the learner's answer until the tutor's next words.",
  code: ['TutorWaiting(h, { agent: "claude_code", wait: "slow" })'],
  variants: [axis("agent", "Agent", { claude_code: "Claude Code", web: "Web tutor" })],
  states: {
    waiting: ["Waiting", "Just the words. Nothing moves."],
    slow: ["Slow", "It says that this one takes longer."],
    lost: ["Lost", "The answer is safe, and can be sent again."],
    gone: ["Agent gone", "The session has to be opened again."]
  },
  defaultViewport: "desktop",
  ...drawn(TutorWaiting<Sync>, Ios.TutorWaiting, waitingSample)
})

export const leaseNoticeExhibit = defineExhibit({
  id: "lease-notice",
  title: "Lease notice",
  group: "Session",
  summary: "Only one place teaches at a time. It says which, and the learner can watch or go on here.",
  code: ['LeaseNotice(h, { holder: { agent: "claude_code", where: "other-agent" }, onWatch, onTakeOver })'],
  states: {
    "other-agent": ["Another agent", "Taking over stops it there."],
    "other-device": ["Another device", "The same agent goes on here."]
  },
  defaultViewport: "desktop",
  ...drawn(LeaseNotice<Sync>, Ios.LeaseNotice, (ctx) => ({
    holder:
      ctx.state === "other-device"
        ? ({ agent: "claude_ai", where: "other-device" } as const)
        : ({ agent: "claude_code", where: "other-agent" } as const),
    onWatch: ctx.stay,
    onTakeOver: ctx.stay
  }))
})
