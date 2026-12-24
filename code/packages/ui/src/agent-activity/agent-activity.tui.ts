import type { OpenTui } from "@effect/ui-opentui"
import { NavLink, Row, Stack, Text } from "@tutor/design-system/tui"
import { ACTIVITY_LABEL, type AgentActivityOptions, activityWords, teachingKey } from "./agent-activity.logic.ts"

/** The courses being taught now, a sentence each, with the way in after it. */
export const AgentActivity = <M>(h: OpenTui.Tags<M>, { teaching }: AgentActivityOptions) =>
  Stack(h)
    .attr("aria-label", ACTIVITY_LABEL)
    .children(
      teaching.map((one, i) => {
        const key = teachingKey(one, i)
        return Row(h, { gap: 4 })
          .key(key)
          .children(
            Text(h, { tone: "quiet" }).style({ flexShrink: 1 }).children(activityWords(one)),
            NavLink(h, { key: `watch:${key}`, label: "Watch", href: one.href })
          )
      })
    )
