import * as IosUi from "@tutor/ui/native"
import { Due } from "@tutor/ui/web"
import { defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"
import { inTime, now } from "./samples.ts"

const offsets: Record<string, Parameters<typeof inTime>[0]> = {
  overdue: { days: -2 },
  now: { hours: -1 },
  today: { hours: 3 },
  later: { days: 4 }
}

export const dueExhibit = defineExhibit({
  id: "due",
  title: "Due",
  group: "Components",
  summary: "When a skill's next review is. It's words and not a badge, and only an overdue one is marked.",
  code: ["Due(h, { at: skill.dueAt, now })"],
  states: {
    overdue: ["Overdue", "From an earlier day."],
    now: ["Now", "From earlier today."],
    today: ["Today", "Still to come today."],
    later: ["Later", "The day, and a date once it's a week off."],
    none: ["None", "The skill hasn't been checked yet."]
  },
  defaultViewport: "phone",
  ...drawn(Due<Sync>, IosUi.Due, ({ state }) => {
    const offset = offsets[state]
    return { at: offset === undefined ? null : inTime(offset), now }
  })
})
