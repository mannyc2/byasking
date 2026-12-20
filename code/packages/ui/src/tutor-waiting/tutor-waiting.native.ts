import type { Native } from "@effect/ui-native"
import { Announce, Icon, Pressable, Row, Span } from "@tutor/design-system/native"
import { keyed } from "../stage/keyed.native.ts"
import { LiveDot } from "../agent-activity/agent-activity.native.ts"
import { type TutorWaitingOptions, waitingButton, waitingWords } from "./tutor-waiting.logic.ts"

export const TutorWaiting = <M>(h: Native.Tags<M>, o: TutorWaitingOptions<M>) => {
  const words = waitingWords(o)
  const button = waitingButton(o)
  return h.view.children(
    o.wait !== null &&
      Row(h, { gap: 3, justify: "center", wrap: true }).children(
        o.wait === "lost"
          ? Row(h, { gap: 2 })
              .style({ flexShrink: 1 })
              .children(Icon(h, { name: "notice", role: "small" }), Span(h, { role: "small" }).children(words))
          : LiveDot(h, { words }),
        button !== undefined && Pressable(h, button)
      ),
    keyed("tutor-waiting", Announce(h, { text: words, urgent: o.wait === "lost" }))
  )
}
