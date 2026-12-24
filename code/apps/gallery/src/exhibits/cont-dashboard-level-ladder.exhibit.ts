import "@tutor/ui/dashboard.css"
import { Level } from "@tutor/domain"
import * as IosUi from "@tutor/ui/dashboard/native"
import { LevelLadder } from "@tutor/ui/dashboard/web"
import { axis, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"

const next = [
  { words: "A check answered on a later day", met: true },
  { words: "Uses it without a hint", met: false }
]

const levels: Record<string, number> = { middle: 2, target: 4, top: 5, start: 0 }

export const levelLadderExhibit = defineExhibit({
  id: "level-ladder",
  title: "LevelLadder",
  group: "Components",
  summary: "Every level of a skill, top first. The highlighter marks where the learner is, and nothing else has a hue.",
  code: ['LevelLadder(h, { skill: "Recollection", level, target, size: "full", next })'],
  variants: [axis("size", "Size", { full: "Full", compact: "Compact" })],
  states: {
    middle: ["On the way", "What the next level still needs sits under it, in full."],
    target: ["At the target", "One note says both."],
    top: ["At the top", "Nothing above, so no checklist."],
    start: ["Not started", "Level 0, with the first step under it."]
  },
  mcp: false,
  defaultViewport: "phone",
  ...drawn(LevelLadder<Sync>, IosUi.LevelLadder, (ctx) => ({
    skill: "Recollection",
    level: Level.make(levels[ctx.state] ?? 2),
    target: Level.make(4),
    size: ctx.option("size", ["full", "compact"]),
    ...(ctx.state === "top" ? {} : { next })
  }))
})
