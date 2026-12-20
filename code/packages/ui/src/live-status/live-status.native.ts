import type { Native } from "@effect/ui-native"
import { Announce, Icon, Pressable, Row, Span } from "@tutor/design-system/native"
import { LiveDot } from "../agent-activity/agent-activity.native.ts"
import { liveAnnouncement, liveRetry, type LiveStatusOptions, liveWords } from "./live-status.logic.ts"

/** The ink dot and its word, or "Offline" with a way to try again. VoiceOver hears each change once. */
export const LiveStatus = <M>(h: Native.Tags<M>, o: LiveStatusOptions<M>) => {
  const retry = liveRetry(o)
  return Row(h, { gap: 3, wrap: true }).children(
    o.state === "offline"
      ? Row(h, { gap: 2 }).children(
          Icon(h, { name: "notice", role: "small", tone: "quiet" }),
          Span(h, { role: "small", tone: "quiet" }).children(liveWords(o.state))
        )
      : LiveDot(h, { words: liveWords(o.state), connecting: o.state === "connecting" }),
    retry !== undefined && Pressable(h, retry),
    Announce(h, { text: liveAnnouncement(o.state), urgent: o.state === "offline" })
  )
}
