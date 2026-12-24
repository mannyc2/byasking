import { Row } from "@tutor/design-system/web"
import type { StepDotsOptions } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { StepDots } from "@tutor/ui/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"

const dots = (ctx: Ctx): StepDotsOptions<Sync> => {
  const count = ctx.option("count", ["few", "many"]) === "many" ? 14 : 5
  const places = { first: 0, middle: Math.floor(count / 2), last: count - 1 }
  return {
    label: "Steps of this scene",
    count,
    current: places[ctx.stateIn(["first", "last"]) ?? "middle"],
    onStep: (index) => ctx.to(index === 0 ? "first" : index === count - 1 ? "last" : "middle")
  }
}

export const stepDotsExhibit = defineExhibit({
  id: "step-dots",
  title: "StepDots",
  group: "Session",
  summary: "Where the scene is, and a way back to any beat of it. Each dot says which step it is.",
  code: ['StepDots(h, { label: "Steps of this scene", count: 5, current, onStep })'],
  variants: [axis("count", "Steps", { few: "Five", many: "Fourteen" })],
  states: {
    first: ["First", "The ones to come are hollow."],
    middle: ["Middle", "The one on the stage is larger."],
    last: ["Last", "Every step has been shown."]
  },
  defaultViewport: "tablet",
  renderWeb: (h, ctx) => Row(h, { justify: "center" }).children(StepDots(h, dots(ctx))),
  renderNative: (h, ctx) => IosUi.StepDots(h, dots(ctx))
})
