import type { Kit } from "../kit/kit.ts"
import {
  stepUpCancel,
  stepUpDialog,
  type StepUpPromptOptions,
  stepUpSend,
  stepUpStatus,
  stepUpTitle,
  stepUpWords
} from "./step-up-prompt.logic.ts"

export const StepUpPrompt = <M>(Ui: Kit<M>, o: StepUpPromptOptions<M>) => {
  const { how, why } = stepUpWords(o)
  const failed = o.state._tag === "Failed"
  const body = Ui.Stack({ gap: 3 }).children(
    Ui.Text().children(why),
    Ui.Text({ tone: "quiet" }).children(how),
    (o.state._tag === "Sent" || failed) &&
      Ui.StatusLine({ words: stepUpStatus(o), tone: failed ? "problem" : "news", silent: true }),
    Ui.Announce({ key: `${o.key}:status`, text: stepUpStatus(o), urgent: failed })
  )
  const send = stepUpSend(o)
  if (o.form === "page") {
    return Ui.AuthCard(
      { icon: "lock", title: stepUpTitle },
      Ui.Stack({ gap: 4 }).children(body, Ui.surface === "native" ? Ui.Pressable(send) : Ui.MainButton(send))
    )
  }
  return Ui.Dialog(stepUpDialog(o), body, [Ui.Pressable(stepUpCancel(o)), Ui.Pressable(send)])
}
