import * as Ios from "@tutor/design-system/native"
import type { Step, StepListOptions } from "@tutor/design-system/options"
import { StepList } from "@tutor/design-system/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"

const labels = ["Fetching the text", "Splitting it into passages", "Numbering the references"]

const steps = <M>(ctx: RenderContext<M>): StepListOptions<M> => {
  const at = ctx.state === "done" ? labels.length : ctx.state === "first" ? 0 : 1
  const detail = (i: number): Partial<Step<M>> =>
    ctx.state === "failed" && i === at
      ? { detail: "Couldn't find any section numbers in this file.", onRetry: ctx.onSync({ state: "middle" }) }
      : i === at
        ? { detail: "About a minute left" }
        : {}
  return {
    label: "Reading in Meno",
    steps: labels.map((label, i) => ({
      label,
      state: i < at ? "done" : i > at ? "later" : ctx.state === "failed" ? "failed" : "current",
      ...detail(i)
    }))
  }
}

export const stepsExhibit = defineExhibit({
  id: "step-list",
  title: "StepList",
  group: "Primitives",
  kind: "primitive",
  summary:
    "Work that happens in order and takes a while. The step in hand is in ink, and a failure says what went wrong.",
  code: ['StepList(h, { label: "Reading in Meno", steps: [{ label: "Fetching the text", state: "current" }] })'],
  variants: [],
  states: [
    { id: "middle", label: "Under way", description: "Finished steps get a check and go quiet." },
    { id: "first", label: "Just started", description: "The first step is in hand, and the rest wait in grey." },
    { id: "failed", label: "Failed", description: "What went wrong, in words, with Try again. No red and no dot." },
    { id: "done", label: "Finished", description: "Every step checked." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "phone",
  renderWeb: (h, ctx) => StepList(h, steps(ctx)),
  renderNative: (h, ctx) => Ios.StepList(h, steps(ctx))
})
