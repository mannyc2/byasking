import "@tutor/ui/dashboard.css"
import type { RecallPoint, RetentionState } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { RetentionCurve } from "@tutor/ui/dashboard/web"
import { axis, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"
import { inTime, now } from "./samples.ts"

/** Recall falls off after the last review, then jumps back at the next. Forty points look smooth on a phone. */
const curve = (fade: number): ReadonlyArray<RecallPoint> =>
  Array.from({ length: 40 }, (_, i) => {
    const day = -6 + i * 0.4
    return { day, recall: Math.exp(-(day + 6) / fade) }
  })

const states: Readonly<Record<string, RetentionState>> = {
  empty: { _tag: "Empty" },
  due: { _tag: "Ready", points: curve(24), next: inTime({ hours: -2 }) }
}

export const retentionCurveExhibit = defineExhibit({
  id: "retention-curve",
  title: "RetentionCurve",
  group: "Components",
  summary: "How likely a skill is to be recalled, in a sentence first, then the line that shows its shape.",
  code: ['RetentionCurve(h, { skill, now, size: "spark", state: { _tag: "Ready", points, next } })'],
  variants: [axis("size", "Size", { full: "Full", spark: "Spark" })],
  states: {
    ready: ["Reviewed", "The target, Now, and the next review, with its day."],
    due: ["Due now", "The next review has come, so it says so."],
    empty: ["No reviews yet", "There's nothing to draw until the first one."]
  },
  mcp: false,
  defaultViewport: "phone",
  ...drawn(RetentionCurve<Sync>, IosUi.RetentionCurve, (ctx) => ({
    skill: "Recollection",
    now,
    size: ctx.option("size", ["full", "spark"]),
    state: states[ctx.state] ?? { _tag: "Ready", points: curve(32), next: inTime({ days: 6 }) }
  }))
})
