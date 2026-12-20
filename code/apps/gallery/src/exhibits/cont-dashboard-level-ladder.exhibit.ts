import "@tutor/ui/dashboard.css"
import { Level } from "@tutor/domain"
import type { LevelLadderOptions } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { LevelLadder } from "@tutor/ui/dashboard/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"

const next = [
  { words: "A check answered on a later day", met: true },
  { words: "Uses it without a hint", met: false }
]

const levels: Record<string, number> = { middle: 2, target: 4, top: 5, start: 0 }

const ladder = <M>(ctx: RenderContext<M>): LevelLadderOptions => ({
  skill: "Recollection",
  level: Level.make(levels[ctx.state] ?? 2),
  target: Level.make(4),
  size: variantValue(ctx.variants, "size", "full") === "compact" ? "compact" : "full",
  ...(ctx.state === "top" ? {} : { next })
})

export const levelLadderExhibit = defineExhibit({
  id: "level-ladder",
  title: "LevelLadder",
  group: "Components",
  kind: "component",
  summary: "Every level of a skill, top first. The highlighter marks where the learner is, and nothing else has a hue.",
  code: ['LevelLadder(h, { skill: "Recollection", level, target, size: "full", next })'],
  variants: [
    {
      key: "size",
      label: "Size",
      defaultValue: "full",
      options: [
        { value: "full", label: "Full" },
        { value: "compact", label: "Compact" }
      ]
    }
  ],
  states: [
    { id: "middle", label: "On the way", description: "What the next level still needs sits under it, in full." },
    { id: "target", label: "At the target", description: "One note says both." },
    { id: "top", label: "At the top", description: "Nothing above, so no checklist." },
    { id: "start", label: "Not started", description: "Level 0, with the first step under it." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "phone",
  renderWeb: (h, ctx) => LevelLadder(h, ladder(ctx)),
  renderNative: (h, ctx) => IosUi.LevelLadder(h, ladder(ctx))
})
