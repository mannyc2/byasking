import type { Native } from "@effect/ui-native"
import { Icon, Pressable, Row, Stack, Text, Time } from "@tutor/design-system/native"
import { ConfirmDialog } from "../confirm-dialog/confirm-dialog.native.ts"
import { StepUpPrompt } from "../step-up-prompt/step-up-prompt.native.ts"
import {
  consequences,
  deleteButton,
  deleteConfirm,
  deleteIntro,
  type DeleteAccountOptions,
  deleteStatus,
  deleteStepUp,
  scheduledWords,
  undoButton,
  undoneWords
} from "./delete-account.logic.ts"
import { Status } from "../sign-in-form/status.native.ts"

const Scheduled = <M>(h: Native.Tags<M>, o: DeleteAccountOptions<M>) =>
  o.state._tag === "Scheduled" &&
  Stack(h, { gap: 4 }).children(
    Text(h).children(scheduledWords, " ", Time(h, { at: o.state.purgeAt, now: o.now, form: "date" }), "."),
    Text(h, { tone: "quiet" }).children("Until then, everything stays as it is."),
    Pressable(h, undoButton(o))
  )

const Asking = <M>(h: Native.Tags<M>, o: DeleteAccountOptions<M>) =>
  Stack(h, { gap: 4 }).children(
    o.state._tag === "Undone" && Row(h, { gap: 2 }).children(Icon(h, { name: "check" }), Text(h).children(undoneWords)),
    Text(h).children("Deleting your account removes:"),
    Stack(h, { gap: 1 })
      .prop("role", "list")
      .children(consequences.map((line) => Text(h).key(line).children(line))),
    Text(h, { tone: "quiet" }).children(deleteIntro(o.graceDays)),
    Pressable(h, deleteButton(o))
  )

export const DeleteAccount = <M>(h: Native.Tags<M>, o: DeleteAccountOptions<M>) =>
  Stack(h, { gap: 4 }).children(
    o.state._tag === "Scheduled" ? Scheduled(h, o) : Asking(h, o),
    ConfirmDialog(h, deleteConfirm(o)),
    StepUpPrompt(h, deleteStepUp(o)),
    Status(h, `${o.key}:status`, { text: deleteStatus(o) })
  )
