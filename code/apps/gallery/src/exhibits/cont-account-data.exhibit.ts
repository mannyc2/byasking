/** What Your data holds: taking a copy of it, and deleting the account. */
import type { DataExportState, DeleteAccountState } from "@tutor/ui/account/logic"
import * as IosAccount from "@tutor/ui/account/native"
import { DataExport, DeleteAccount } from "@tutor/ui/account/web"
import { defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"
import { EMAIL, inTime, now } from "./samples.ts"

const exportStates: Record<string, DataExportState> = {
  preparing: { _tag: "Preparing" },
  saved: { _tag: "Saved", file: "socratic-tutor-export.json" },
  failed: { _tag: "Failed", message: "The export didn't come through. Try again." }
}

export const contAccountDataExportExhibit = defineExhibit({
  id: "cont-account-data-export",
  title: "DataExport",
  group: "Components",
  summary: "A copy of everything the tutor keeps about you. One press makes the file and saves it.",
  code: ["DataExport(h, { state, onStart })"],
  states: {
    idle: ["Not asked", "What's in the copy, and one button."],
    preparing: ["Preparing", "The button rests, and says to stay until it's done."],
    saved: ["Saved", "The file's name, and the button again."],
    failed: ["Failed", "What went wrong. The button tries again."]
  },
  mcp: false,
  defaultViewport: "tablet",
  ...drawn(DataExport<Sync>, IosAccount.DataExport, (ctx) => ({
    state: exportStates[ctx.state] ?? { _tag: "Idle" },
    onStart: ctx.to("preparing")
  }))
})

const deleteStates: Record<string, DeleteAccountState> = {
  confirming: { _tag: "Confirming" },
  stepUp: { _tag: "StepUpRequired", stepUp: { _tag: "Idle" } },
  stepUpSent: { _tag: "StepUpRequired", stepUp: { _tag: "Sent" } },
  scheduled: { _tag: "Scheduled", purgeAt: inTime({ days: 30 }) },
  undone: { _tag: "Undone" }
}

export const contAccountDeleteAccountExhibit = defineExhibit({
  id: "cont-account-delete-account",
  title: "DeleteAccount",
  group: "Components",
  summary:
    "What deleting takes with it, a fresh sign-in, one red button to confirm, and thirty days in which it can still be called off.",
  code: ["DeleteAccount(h, { key, now, state, email, onDelete, onConfirm, onCancel, onUndo, onSendLink })"],
  states: {
    idle: ["Not asked", "How long there is to change your mind, and a plain button to start."],
    confirming: ["Confirming", "The losses, the date it can be called off by, and the red button."],
    stepUp: ["Sign in again", "The last sign-in is too old, so a link comes first."],
    stepUpSent: ["Link sent", "Says to open the link, then come back."],
    scheduled: ["Scheduled", "When it happens, and the way to call it off."],
    undone: ["Called off", "The account stays, as it was."]
  },
  mcp: false,
  defaultViewport: "tablet",
  coversPage: true,
  ...drawn(DeleteAccount<Sync>, IosAccount.DeleteAccount, (ctx) => ({
    key: ctx.key("delete"),
    now,
    state: deleteStates[ctx.state] ?? { _tag: "Idle" },
    email: EMAIL,
    onDelete: ctx.to("confirming"),
    onConfirm: ctx.to("scheduled"),
    onCancel: ctx.to("idle"),
    onUndo: ctx.to("undone"),
    onSendLink: ctx.to("stepUpSent")
  }))
})
