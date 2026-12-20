import type { OpenTui } from "@effect/ui-opentui"
import { Icon, Pressable, Row, Text } from "@tutor/design-system/tui"
import { LiveDot } from "../agent-activity/agent-activity.tui.ts"
import { type TutorWaitingOptions, waitingButton, waitingWords } from "./tutor-waiting.logic.ts"

/** What the tutor is doing while there's nothing to read. Nothing, while it isn't. */
export const TutorWaiting = <M>(h: OpenTui.Tags<M>, o: TutorWaitingOptions<M>) => {
  if (o.wait === null) return null
  const words = waitingWords(o)
  const button = waitingButton(o)
  return Row(h, { gap: 3, align: "start", wrap: true }).children(
    o.wait === "lost"
      ? Row(h, { gap: 2, align: "start" }).children(Icon(h, { name: "notice" }), Text(h).children(words))
      : LiveDot(h, { words }),
    button !== undefined && Pressable(h, button)
  )
}
