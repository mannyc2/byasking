import type { DueOptions } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { Due } from "@tutor/ui/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"
import { inTime, now } from "./samples.ts"

const offsets: Record<string, Parameters<typeof inTime>[0]> = {
  overdue: { days: -2 },
  now: { hours: -1 },
  today: { hours: 3 },
  later: { days: 4 }
}

const due = <M>(ctx: RenderContext<M>): DueOptions => {
  const offset = offsets[ctx.state]
  return { at: offset === undefined ? null : inTime(offset), now }
}

export const dueExhibit = defineExhibit({
  id: "due",
  title: "Due",
  group: "Components",
  kind: "component",
  summary: "When a skill's next review is. It's words and not a badge, and only an overdue one is marked.",
  code: ["Due(h, { at: skill.dueAt, now })"],
  variants: [],
  states: [
    { id: "overdue", label: "Overdue", description: "From an earlier day." },
    { id: "now", label: "Now", description: "From earlier today." },
    { id: "today", label: "Today", description: "Still to come today." },
    { id: "later", label: "Later", description: "The day, and a date once it's a week off." },
    { id: "none", label: "None", description: "The skill hasn't been checked yet." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "phone",
  renderWeb: (h, ctx) => Due(h, due(ctx)),
  renderNative: (h, ctx) => IosUi.Due(h, due(ctx))
})
