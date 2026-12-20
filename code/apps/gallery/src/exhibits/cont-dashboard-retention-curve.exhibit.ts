import "@tutor/ui/dashboard.css"
import type { RecallPoint, RetentionCurveOptions, RetentionState } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { RetentionCurve } from "@tutor/ui/dashboard/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"
import { inTime, now } from "./samples.ts"

/** Recall falls off after the last review, then jumps back at the next. Forty points look smooth on a phone. */
const curve = (fade: number): ReadonlyArray<RecallPoint> =>
  Array.from({ length: 40 }, (_, i) => {
    const day = -6 + i * 0.4
    return { day, recall: Math.exp(-(day + 6) / fade) }
  })

const stateOf = (state: string): RetentionState => {
  switch (state) {
    case "empty":
      return { _tag: "Empty" }
    case "due":
      return { _tag: "Ready", points: curve(24), next: inTime({ hours: -2 }) }
    default:
      return { _tag: "Ready", points: curve(32), next: inTime({ days: 6 }) }
  }
}

const retention = <M>(ctx: RenderContext<M>): RetentionCurveOptions => ({
  skill: "Recollection",
  now,
  size: variantValue(ctx.variants, "size", "full") === "spark" ? "spark" : "full",
  state: stateOf(ctx.state)
})

export const retentionCurveExhibit = defineExhibit({
  id: "retention-curve",
  title: "RetentionCurve",
  group: "Components",
  kind: "component",
  summary: "How likely a skill is to be recalled, in a sentence first, then the line that shows its shape.",
  code: ['RetentionCurve(h, { skill, now, size: "spark", state: { _tag: "Ready", points, next } })'],
  variants: [
    {
      key: "size",
      label: "Size",
      defaultValue: "full",
      options: [
        { value: "full", label: "Full" },
        { value: "spark", label: "Spark" }
      ]
    }
  ],
  states: [
    { id: "ready", label: "Reviewed", description: "The target, Now, and the next review, with its day." },
    { id: "due", label: "Due now", description: "The next review has come, so it says so." },
    { id: "empty", label: "No reviews yet", description: "There's nothing to draw until the first one." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "phone",
  renderWeb: (h, ctx) => RetentionCurve(h, retention(ctx)),
  renderNative: (h, ctx) => IosUi.RetentionCurve(h, retention(ctx))
})
