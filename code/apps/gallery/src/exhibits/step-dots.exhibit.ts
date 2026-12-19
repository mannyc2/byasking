import { Row } from "@tutor/design-system/web"
import type { StepDotsOptions } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { StepDots } from "@tutor/ui/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"

const steps = ["first", "middle", "last"] as const

const dots = <M>(ctx: RenderContext<M>): StepDotsOptions<M> => {
  const count = variantValue(ctx.variants, "count", "few") === "many" ? 14 : 5
  const places = { first: 0, middle: Math.floor(count / 2), last: count - 1 }
  const state = steps.find((id) => id === ctx.state) ?? "middle"
  return {
    label: "Steps of this scene",
    count,
    current: places[state],
    onStep: (index) => ctx.onSync({ state: index === 0 ? "first" : index === count - 1 ? "last" : "middle" })
  }
}

export const stepDotsExhibit = defineExhibit({
  id: "step-dots",
  title: "StepDots",
  group: "Session",
  kind: "component",
  summary: "Where the scene is, and a way back to any beat of it. Each dot says which step it is.",
  code: ['StepDots(h, { label: "Steps of this scene", count: 5, current, onStep })'],
  variants: [
    {
      key: "count",
      label: "Steps",
      defaultValue: "few",
      options: [
        { value: "few", label: "Five" },
        { value: "many", label: "Fourteen" }
      ]
    }
  ],
  states: [
    { id: "first", label: "First", description: "The ones to come are hollow." },
    { id: "middle", label: "Middle", description: "The one on the stage is larger." },
    { id: "last", label: "Last", description: "Every step has been shown." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "tablet",
  renderWeb: (h, ctx) => Row(h, { justify: "center" }).children(StepDots(h, dots(ctx))),
  renderNative: (h, ctx) => IosUi.StepDots(h, dots(ctx))
})
