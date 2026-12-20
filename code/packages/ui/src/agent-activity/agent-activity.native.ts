import type { Native } from "@effect/ui-native"
import { NavLink, Row, Span } from "@tutor/design-system/native"
import { color } from "@tutor/design-system/native/theme"
import { type AgentActivityOptions, activityWords, type LiveDotOptions, watchLabel } from "./agent-activity.logic.ts"

/** It stays still on iOS. */
export const LiveDot = <M>(h: Native.Tags<M>, { connecting = false, words }: LiveDotOptions) =>
  Row(h, { gap: 2 })
    .style({ flexShrink: 1 })
    .children(
      h.view.prop("accessibilityElementsHidden", true).style({
        width: 6,
        height: 6,
        borderRadius: 3,
        ...(connecting ? { borderWidth: 1, borderColor: color.textMuted } : { backgroundColor: color.action })
      }),
      Span(h, { role: "small", tone: "quiet" }).style({ flexShrink: 1 }).children(words)
    )

export const AgentActivity = <M>(h: Native.Tags<M>, o: AgentActivityOptions) =>
  Row(h, { gap: 3, justify: "between" }).children(
    LiveDot(h, { words: activityWords(o) }),
    NavLink(h, { label: "Watch", href: o.href }).prop("accessibilityLabel", watchLabel(o))
  )
