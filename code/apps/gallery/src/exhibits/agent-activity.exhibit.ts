import * as Ios from "@tutor/design-system/native"
import { Stack } from "@tutor/design-system/web"
import type { AgentActivityOptions } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { AgentActivity, LiveDot } from "@tutor/ui/web"
import { defineExhibit } from "../core/exhibit.ts"

const activity: AgentActivityOptions = { agent: "claude_code", course: "Plato's Meno", href: "#session" }
const dot = (state: string) =>
  state === "connecting" ? { words: "Connecting", connecting: true } : { words: "Live", connecting: false }

export const agentActivityExhibit = defineExhibit({
  id: "agent-activity",
  title: "AgentActivity and LiveDot",
  group: "Components",
  kind: "component",
  summary: "Something going on now: who is teaching, and whether this page is following it.",
  code: [
    'AgentActivity(h, { agent: "claude_code", course: "Plato\'s Meno", href })',
    'LiveDot(h, { words: "Connecting", connecting: true })'
  ],
  variants: [],
  states: [
    {
      id: "live",
      label: "Live",
      description: "The dot pulses on the web, and stays still for reduced motion and on iOS."
    },
    { id: "connecting", label: "Connecting", description: "Hollow and still." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "phone",
  renderWeb: (h, { state }) =>
    Stack(h, { gap: 5 }).children(LiveDot(h, dot(state)), state === "live" && AgentActivity(h, activity)),
  renderNative: (h, { state }) =>
    Ios.Stack(h, { gap: 5 }).children(
      IosUi.LiveDot(h, dot(state)),
      state === "live" && IosUi.AgentActivity(h, activity)
    )
})
