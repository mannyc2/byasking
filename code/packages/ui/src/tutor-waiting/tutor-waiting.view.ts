import type { Kit } from "../kit/kit.ts"
import { type TutorWaitingOptions, waitingButton, waitingWords } from "./tutor-waiting.logic.ts"

export const TutorWaiting = <M>(Ui: Kit<M>, o: TutorWaitingOptions<M>) => {
  const words = waitingWords(o)
  const button = waitingButton(o)
  const lost = o.wait === "lost"
  const tui = Ui.surface === "tui"
  if (tui && o.wait === null) return null
  const top = tui && ({ align: "start" } as const)
  return Ui.Block({}).children(
    o.wait !== null &&
      Ui.Row({ gap: 3, wrap: true, ...top, ...(Ui.surface === "native" && { justify: "center" }) }).children(
        lost
          ? Ui.look(Ui.Row({ gap: 2, ...top }), { native: { flexShrink: 1 } }).children(
              Ui.Icon({ name: "notice", role: "small" }),
              Ui.Span({ role: "small" }).children(words)
            )
          : Ui.Span({ role: "small", tone: "quiet" }).children(words),
        button !== undefined && Ui.Pressable(button)
      ),
    Ui.Announce({ key: "tutor-waiting", text: words, urgent: lost })
  )
}
