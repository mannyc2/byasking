import type { ScreenKit } from "../kit/kit.ts"
import { checkEmailActions, type CheckEmailOptions, checkEmailWords, resentWords } from "./check-email.logic.ts"

export const CheckEmail = <M>(Ui: ScreenKit<M>, o: CheckEmailOptions<M>) => {
  const { body, title } = checkEmailWords(o)
  const { change, resend } = checkEmailActions(o)
  return Ui.AuthCard(
    { icon: "mail", title, lead: body },
    Ui.Stack({ gap: 4 }).children(
      o.state._tag === "Resent" && Ui.Text().children(resentWords),
      o.state._tag === "ResendLater" &&
        Ui.Text({ tone: "quiet" }).children(
          "You can ask for another ",
          Ui.Time({ at: o.state.until, now: o.now, ...(Ui.surface === "native" && { tone: "quiet" }) }),
          "."
        ),
      Ui.MainButton(resend),
      Ui.surface === "web" ? Ui.MainButton(change) : Ui.Pressable(change),
      Ui.Announce({ key: "check-email:status", text: o.state._tag === "Resent" ? resentWords : "" })
    )
  )
}
