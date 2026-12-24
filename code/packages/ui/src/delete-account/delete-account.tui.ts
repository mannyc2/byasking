import type { OpenTui } from "@effect/ui-opentui"
import { timeWords } from "@tutor/design-system/options"
import { Icon, Pressable, Row, Stack, Text } from "@tutor/design-system/tui"
import { ConfirmDialog } from "../confirm-dialog/confirm-dialog.view.ts"
import { StepUpPrompt } from "../step-up-prompt/step-up-prompt.view.ts"
import {
  deleteButton,
  deleteConfirm,
  deleteIntro,
  type DeleteAccountOptions,
  deleteStepUp,
  scheduledWords,
  undoButton,
  undoneWords
} from "./delete-account.logic.ts"
import { tuiKit } from "../kit/kit.tui.ts"

const Asking = <M>(h: OpenTui.Tags<M>, o: DeleteAccountOptions<M>) =>
  Stack(h, { gap: 4 }).children(
    o.state._tag === "Undone" && Row(h, { gap: 2 }).children(Icon(h, { name: "check" }), Text(h).children(undoneWords)),
    Text(h, { tone: "quiet" }).children(deleteIntro(o.graceDays)),
    Pressable(h, deleteButton(o))
  )

export const DeleteAccount = <M>(h: OpenTui.Tags<M>, o: DeleteAccountOptions<M>) =>
  Stack(h, { gap: 4 }).children(
    o.state._tag === "Scheduled"
      ? Stack(h, { gap: 4 }).children(
          Text(h).children(`${scheduledWords} ${timeWords({ at: o.state.purgeAt, now: o.now, form: "date" })}.`),
          Text(h, { tone: "quiet" }).children("Until then, everything stays as it is."),
          Pressable(h, undoButton(o))
        )
      : Asking(h, o),
    ConfirmDialog(tuiKit(h), deleteConfirm(o)),
    StepUpPrompt(tuiKit(h), deleteStepUp(o))
  )
