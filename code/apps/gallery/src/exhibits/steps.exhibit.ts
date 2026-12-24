import * as Ios from "@tutor/design-system/native"
import type { Step, StepListOptions } from "@tutor/design-system/options"
import { StepList } from "@tutor/design-system/web"
import { type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"

const labels = ["Fetching the text", "Splitting it into passages", "Numbering the references"]

const steps = (ctx: Ctx): StepListOptions<Sync> => {
  const at = ctx.state === "done" ? labels.length : ctx.state === "first" ? 0 : 1
  const detail = (i: number): Partial<Step<Sync>> =>
    ctx.state === "failed" && i === at
      ? { detail: "Couldn't find any section numbers in this file.", onRetry: ctx.to("middle") }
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
  summary:
    "Work that happens in order and takes a while. The step in hand is in ink, and a failure says what went wrong.",
  code: ['StepList(h, { label: "Reading in Meno", steps: [{ label: "Fetching the text", state: "current" }] })'],
  states: {
    middle: ["Under way", "Finished steps get a check and go quiet."],
    first: ["Just started", "The first step is in hand, and the rest wait in grey."],
    failed: ["Failed", "What went wrong, in words, with Try again. No red and no dot."],
    done: ["Finished", "Every step checked."]
  },
  defaultViewport: "phone",
  ...drawn(StepList<Sync>, Ios.StepList, steps)
})
