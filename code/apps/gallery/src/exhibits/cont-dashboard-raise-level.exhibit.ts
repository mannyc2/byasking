import { Level } from "@tutor/domain"
import type { RaiseLevelOptions, RaiseLevelState } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { RaiseLevel } from "@tutor/ui/dashboard/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"

const missing = {
  to: Level.make(3),
  requirements: [
    { words: "Uses it without a hint", met: true },
    { words: "A check answered on a later day", met: false }
  ]
}

const stateOf = (state: string): RaiseLevelState => {
  switch (state) {
    case "requesting":
      return { _tag: "Requesting" }
    case "refused":
      return { _tag: "Refused", missing }
    case "raised":
      return { _tag: "Raised", to: Level.make(3) }
    case "stale":
      return { _tag: "Stale" }
    default:
      return { _tag: "Idle" }
  }
}

const raise = <M>(ctx: RenderContext<M>): RaiseLevelOptions<M> => ({
  skill: "Recollection",
  level: Level.make(ctx.state === "top" ? 5 : 2),
  state: stateOf(ctx.state),
  onRequest: ctx.onSync({ state: "requesting" }),
  onReload: ctx.onSync({ state: "idle" })
})

export const raiseLevelExhibit = defineExhibit({
  id: "raise-level",
  title: "RaiseLevel",
  group: "Components",
  kind: "component",
  summary: "The learner says they know it already. The tutor raises the level, or shows what's missing.",
  code: ["RaiseLevel(h, { skill, level, state, onRequest, onReload })"],
  variants: [],
  states: [
    { id: "idle", label: "Ready", description: "A plain button: practising is the page's primary." },
    { id: "requesting", label: "Asking", description: "The button waits, so it can't be asked twice." },
    { id: "refused", label: "Not raised", description: "The same checklist an agent gets." },
    { id: "raised", label: "Raised", description: "Agree's double underline on the new level." },
    { id: "stale", label: "Out of date", description: "The level changed elsewhere, so it loads again first." },
    { id: "top", label: "At the top", description: "Nothing higher to ask for." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "phone",
  renderWeb: (h, ctx) => RaiseLevel(h, raise(ctx)),
  renderNative: (h, ctx) => IosUi.RaiseLevel(h, raise(ctx))
})
