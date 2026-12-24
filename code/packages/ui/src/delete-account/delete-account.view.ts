import { ConfirmDialog } from "../confirm-dialog/confirm-dialog.view.ts"
import type { ScreenKit } from "../kit/kit.ts"
import { StepUpPrompt } from "../step-up-prompt/step-up-prompt.view.ts"
import {
  deleteButton,
  deleteConfirm,
  deleteIntro,
  type DeleteAccountOptions,
  deleteStatus,
  deleteStepUp,
  deleteTitle,
  scheduledHead,
  scheduledWords,
  undoButton,
  undoneWords
} from "./delete-account.logic.ts"

const Asking = <M>(Ui: ScreenKit<M>, o: DeleteAccountOptions<M>) => {
  const start = Ui.Pressable(deleteButton(o))
  return Ui.Stack({ gap: 4 }).children(
    o.state._tag === "Undone" &&
      Ui.Row({ gap: 2 })
        .key("undone")
        .children(Ui.Icon({ name: "check" }), Ui.Text().children(undoneWords)),
    Ui.Block({})
      .key("asking")
      .children(
        Ui.Panel(
          { title: deleteTitle, detail: deleteIntro(o.graceDays) },
          undefined,
          Ui.surface === "web" ? { actions: start } : { lead: Ui.Tile({ icon: "trash", tone: "quiet" }), foot: start }
        )
      )
  )
}

export const DeleteAccount = <M>(Ui: ScreenKit<M>, o: DeleteAccountOptions<M>) =>
  Ui.look(Ui.Stack({ gap: 4 }), { web: "c-settings" }).children(
    o.state._tag === "Scheduled"
      ? Ui.Panel(
          scheduledHead,
          Ui.Text().children(scheduledWords, " ", Ui.Time({ at: o.state.purgeAt, now: o.now, form: "date" }), "."),
          { lead: Ui.Tile({ icon: "clock" }), foot: Ui.Pressable(undoButton(o)) }
        )
      : Asking(Ui, o),
    ConfirmDialog(Ui, deleteConfirm(o)),
    StepUpPrompt(Ui, deleteStepUp(o)),
    Ui.Announce({ key: `${o.key}:status`, text: deleteStatus(o) })
  )
