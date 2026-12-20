import { Announce, Icon, Pressable, Row, Stack, Text, Time } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { ConfirmDialog } from "../confirm-dialog/confirm-dialog.web.ts"
import { StepUpPrompt } from "../step-up-prompt/step-up-prompt.web.ts"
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

const Scheduled = <M>(h: Html.H<M>, o: DeleteAccountOptions<M>) =>
  o.state._tag === "Scheduled" &&
  Stack(h, { gap: 4, align: "start" }).children(
    Text(h).children(scheduledWords, " ", Time(h, { at: o.state.purgeAt, now: o.now, form: "date" }), "."),
    Text(h, { tone: "quiet" }).class("c-settings-words").children("Until then, everything stays as it is."),
    Pressable(h, undoButton(o))
  )

const Asking = <M>(h: Html.H<M>, o: DeleteAccountOptions<M>) =>
  Stack(h, { gap: 4, align: "start" }).children(
    o.state._tag === "Undone" && Row(h, { gap: 2 }).children(Icon(h, { name: "check" }), Text(h).children(undoneWords)),
    Text(h).children("Deleting your account removes:"),
    h.ul.class("c-settings-list").children(consequences.map((line) => h.li.key(line).children(Text(h).children(line)))),
    Text(h, { tone: "quiet" }).class("c-settings-words").children(deleteIntro(o.graceDays)),
    Pressable(h, deleteButton(o))
  )

export const DeleteAccount = <M>(h: Html.H<M>, o: DeleteAccountOptions<M>) =>
  Stack(h, { gap: 4 })
    .class("c-settings")
    .children(
      o.state._tag === "Scheduled" ? Scheduled(h, o) : Asking(h, o),
      ConfirmDialog(h, deleteConfirm(o)),
      StepUpPrompt(h, deleteStepUp(o)),
      Announce(h, { text: deleteStatus(o) })
    )
