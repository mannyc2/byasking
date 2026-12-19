import type { ProvenanceOptions } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { Provenance } from "@tutor/ui/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"
import { inTime, now } from "./samples.ts"

const made = <M>(ctx: RenderContext<M>): ProvenanceOptions =>
  ctx.state === "learner"
    ? { by: "learner", at: inTime({ days: -3 }), now }
    : { by: "claude_code", at: inTime({ minutes: -4 }), now, from: "Meno 85d" }

export const provenanceExhibit = defineExhibit({
  id: "provenance",
  title: "Provenance",
  group: "Components",
  kind: "component",
  summary: "Who made something, when, and from what. Each has its own place and its own label.",
  code: ['Provenance(h, { by: "claude_code", at, now, from: "Meno 85d" })'],
  variants: [],
  states: [
    { id: "agent", label: "By an agent", description: "The exact time shows on hover." },
    { id: "learner", label: "By the learner", description: "What they added themselves." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "phone",
  renderWeb: (h, ctx) => Provenance(h, made(ctx)),
  renderNative: (h, ctx) => IosUi.Provenance(h, made(ctx))
})
