import type { Kit } from "../kit/kit.ts"
import { liveAnnouncement, liveRetry, type LiveStatusOptions, liveWords } from "./live-status.logic.ts"

/** The word for it, or "Offline" with a way to try again. Screen readers hear each change once. */
export const LiveStatus = <M>(Ui: Kit<M>, o: LiveStatusOptions<M>) => {
  const retry = liveRetry(o)
  return Ui.Row({ gap: 3, wrap: true }).children(
    o.state === "offline"
      ? Ui.Badge({ label: liveWords(o.state), icon: "notice" })
      : Ui.Span({ role: "small", tone: "quiet" }).children(liveWords(o.state)),
    retry !== undefined && Ui.Pressable(retry),
    Ui.Announce({ text: liveAnnouncement(o.state), urgent: o.state === "offline" })
  )
}
