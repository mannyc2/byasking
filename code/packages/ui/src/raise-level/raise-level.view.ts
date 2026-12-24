import type { ScreenKit } from "../kit/kit.ts"
import { raiseAnnouncement, raiseButton, type RaiseLevelOptions, raiseWords } from "./raise-level.logic.ts"

/** Asking for a higher level. A refusal shows what's missing, and a raise carries agree's double underline. */
export const RaiseLevel = <M>(Ui: ScreenKit<M>, o: RaiseLevelOptions<M>) => {
  const button = raiseButton(o)
  const words = raiseWords(o)
  if (o.state._tag === "Refused") {
    return Ui.Stack({ gap: 4 }).children(
      Ui.Panel({ tone: "well", label: "What's missing" }, Ui.MissingEvidence(o.state.missing)),
      button !== undefined && Ui.Row().children(Ui.Pressable(button)),
      Ui.Announce({ text: raiseAnnouncement(o) })
    )
  }
  return Ui.Stack({ gap: 3, align: "start" }).children(
    words !== undefined &&
      Ui.Text({ tone: o.state._tag === "Raised" ? "default" : "quiet" }).children(
        o.state._tag === "Raised" ? Ui.Mark({ state: "agree" }).children(words) : words
      ),
    button !== undefined && Ui.Pressable(button),
    Ui.Announce({ text: raiseAnnouncement(o) })
  )
}
