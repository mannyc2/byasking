import * as IosUi from "@tutor/ui/native"
import { AgentActivity } from "@tutor/ui/web"
import { defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"

const meno = {
  agent: "claude_code",
  course: "Plato's Meno: Virtue, Enquiry and Recollection",
  href: "#meno"
} as const
const euclid = { agent: "cursor", course: "Euclid's Elements, Book I", href: "#euclid" } as const

export const agentActivityExhibit = defineExhibit({
  id: "agent-activity",
  title: "AgentActivity",
  group: "Components",
  summary: "The courses an agent is teaching right now, each with the way in to watch.",
  code: ['AgentActivity(h, { teaching: [{ agent: "claude_code", course: "Plato\'s Meno", href }] })'],
  states: {
    one: ["One course", "The course first, then who's teaching it. Nothing moves."],
    several: ["Several", "One list, a row for each course."]
  },
  defaultViewport: "phone",
  ...drawn(AgentActivity<Sync>, IosUi.AgentActivity, ({ state }) => ({
    teaching: state === "several" ? [meno, euclid] : [meno]
  }))
})
