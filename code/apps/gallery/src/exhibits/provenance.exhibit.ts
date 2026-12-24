import * as IosUi from "@tutor/ui/native"
import { Provenance } from "@tutor/ui/web"
import { defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"
import { inTime, now } from "./samples.ts"

export const provenanceExhibit = defineExhibit({
  id: "provenance",
  title: "Provenance",
  group: "Components",
  summary: "Who made something, when, and from what. Each has its own place and its own label.",
  code: ['Provenance(h, { by: "claude_code", at, now, from: "Meno 85d" })'],
  states: {
    agent: ["By an agent", "The exact time shows on hover."],
    learner: ["By the learner", "What they added themselves."]
  },
  defaultViewport: "phone",
  ...drawn(Provenance<Sync>, IosUi.Provenance, (ctx) =>
    ctx.state === "learner"
      ? { by: "learner" as const, at: inTime({ days: -3 }), now }
      : { by: "claude_code" as const, at: inTime({ minutes: -4 }), now, from: "Meno 85d" }
  )
})
