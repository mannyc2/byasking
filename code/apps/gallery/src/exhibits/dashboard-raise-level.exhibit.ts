import { Level } from "@tutor/domain"
import type { RaiseLevelState } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { RaiseLevel } from "@tutor/ui/dashboard/web"
import { defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"

const missing = {
  to: Level.make(3),
  requirements: [
    { words: "Uses it without a hint", met: true },
    { words: "A check answered on a later day", met: false }
  ]
}

const states: Readonly<Record<string, RaiseLevelState>> = {
  requesting: { _tag: "Requesting" },
  refused: { _tag: "Refused", missing },
  raised: { _tag: "Raised", to: Level.make(3) },
  stale: { _tag: "Stale" }
}

export const raiseLevelExhibit = defineExhibit({
  id: "raise-level",
  title: "RaiseLevel",
  group: "Components",
  summary: "The learner says they know it already. The tutor raises the level, or shows what's missing.",
  code: ["RaiseLevel(h, { skill, level, state, onRequest, onReload })"],
  states: {
    idle: ["Ready", "A plain button: practising is the page's primary."],
    requesting: ["Asking", "The button waits, so it can't be asked twice."],
    refused: ["Not raised", "The same checklist an agent gets."],
    raised: ["Raised", "Agree's double underline on the new level."],
    stale: ["Out of date", "The level changed elsewhere, so it loads again first."],
    top: ["At the top", "Nothing higher to ask for."]
  },
  mcp: false,
  defaultViewport: "phone",
  ...drawn(RaiseLevel<Sync>, IosUi.RaiseLevel, (ctx) => ({
    skill: "Recollection",
    level: Level.make(ctx.state === "top" ? 5 : 2),
    state: states[ctx.state] ?? { _tag: "Idle" },
    onRequest: ctx.to("requesting"),
    onReload: ctx.to("idle")
  }))
})
