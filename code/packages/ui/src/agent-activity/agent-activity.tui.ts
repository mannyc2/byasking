import type { OpenTui } from "@effect/ui-opentui"
import { NavLink, Row, Text } from "@tutor/design-system/tui"
import { type AgentActivityOptions, activityWords, type LiveDotOptions } from "./agent-activity.logic.ts"

/** A dot in ink, always beside the words it's about. It stays still, and it's open while nothing is connected yet. */
export const LiveDot = <M>(h: OpenTui.Tags<M>, { connecting = false, words }: LiveDotOptions) =>
  Row(h, { gap: 2, align: "start" })
    .style({ flexShrink: 1 })
    .children(
      Text(h, { nowrap: true, ...(connecting ? { tone: "muted" as const } : {}) }).children(connecting ? "○" : "●"),
      Text(h, { tone: "quiet" }).children(words)
    )

export const AgentActivity = <M>(h: OpenTui.Tags<M>, o: AgentActivityOptions) =>
  Row(h, { gap: 4 }).children(
    LiveDot(h, { words: activityWords(o) }),
    NavLink(h, { key: "watch", label: "Watch", href: o.href })
  )
