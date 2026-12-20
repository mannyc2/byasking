import { Announce, Icon, Pressable, Row, Span } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { LiveDot } from "../agent-activity/agent-activity.web.ts"
import { type TutorWaitingOptions, waitingButton, waitingWords } from "./tutor-waiting.logic.ts"

export const TutorWaiting = <M>(h: Html.H<M>, o: TutorWaitingOptions<M>) => {
  const words = waitingWords(o)
  const button = waitingButton(o)
  return h.div.children(
    o.wait !== null &&
      Row(h, { gap: 3, justify: "center", wrap: true }).children(
        o.wait === "lost"
          ? Row(h, { gap: 2 }).children(
              Icon(h, { name: "notice", role: "small" }),
              Span(h, { role: "small" }).children(words)
            )
          : LiveDot(h, { words }),
        button !== undefined && Pressable(h, button)
      ),
    Announce(h, { text: words, urgent: o.wait === "lost" })
  )
}
