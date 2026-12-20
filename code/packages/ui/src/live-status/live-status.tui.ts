import type { OpenTui } from "@effect/ui-opentui"
import { Icon, Pressable, Row, Text } from "@tutor/design-system/tui"
import { LiveDot } from "../agent-activity/agent-activity.tui.ts"
import { liveRetry, type LiveStatusOptions, liveWords } from "./live-status.logic.ts"

/** The ink dot and its word, or "Offline" with a way to try again. */
export const LiveStatus = <M>(h: OpenTui.Tags<M>, o: LiveStatusOptions<M>) => {
  const retry = liveRetry(o)
  return Row(h, { gap: 3 }).children(
    o.state === "offline"
      ? Row(h, { gap: 2 }).children(
          Icon(h, { name: "notice" }),
          Text(h, { tone: "quiet", nowrap: true }).children(liveWords(o.state))
        )
      : LiveDot(h, { words: liveWords(o.state), connecting: o.state === "connecting" }),
    retry !== undefined && Pressable(h, retry)
  )
}
