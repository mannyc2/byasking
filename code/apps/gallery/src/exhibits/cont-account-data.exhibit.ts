/** Two settings tabs about your data: taking a copy of it, and deleting the account. */
import type {
  DataExportOptions,
  DataExportState,
  DeleteAccountOptions,
  DeleteAccountState
} from "@tutor/ui/account/logic"
import * as IosAccount from "@tutor/ui/account/native"
import { DataExport, DeleteAccount } from "@tutor/ui/account/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"
import { EMAIL, surfaces, to } from "./cont-account-shared.exhibit.ts"
import { inTime, now } from "./samples.ts"

const exportStates: Record<string, DataExportState> = {
  preparing: { _tag: "Preparing" },
  ready: { _tag: "Ready", url: "#export.zip", expiresAt: inTime({ days: 7 }) },
  expired: { _tag: "Expired" },
  limited: { _tag: "Limited", until: inTime({ hours: 20 }) }
}

const dataExport = <M>(ctx: RenderContext<M>): DataExportOptions<M> => ({
  now,
  state: exportStates[ctx.state] ?? { _tag: "Idle" },
  onStart: to(ctx, "preparing")
})

export const contAccountDataExportExhibit = defineExhibit({
  id: "cont-account-data-export",
  title: "DataExport",
  group: "Components",
  kind: "component",
  summary:
    "A copy of everything you made and did, in files you can open. It takes a while, so the page says when it's ready.",
  code: ["DataExport(h, { now, state, onStart })"],
  variants: [],
  states: [
    { id: "idle", label: "Not asked", description: "What's in the copy, and one button." },
    { id: "preparing", label: "Preparing", description: "Says the copy is being made, and that the page can close." },
    { id: "ready", label: "Ready", description: "A download, and until when it works." },
    { id: "expired", label: "Expired", description: "The download stopped working. Makes another." },
    { id: "limited", label: "Too soon", description: "One copy a day. When the next can be made." }
  ],
  surfaces,
  defaultViewport: "tablet",
  renderWeb: (h, ctx) => DataExport(h, dataExport(ctx)),
  renderNative: (h, ctx) => IosAccount.DataExport(h, dataExport(ctx))
})

const deleteStates: Record<string, DeleteAccountState> = {
  confirming: { _tag: "Confirming" },
  stepUp: { _tag: "StepUpRequired", stepUp: { _tag: "Idle" } },
  stepUpSent: { _tag: "StepUpRequired", stepUp: { _tag: "Sent" } },
  scheduled: { _tag: "Scheduled", purgeAt: inTime({ days: 30 }) },
  undone: { _tag: "Undone" }
}

const deleteAccount = <M>(ctx: RenderContext<M>): DeleteAccountOptions<M> => ({
  key: `delete:${ctx.instance}`,
  now,
  state: deleteStates[ctx.state] ?? { _tag: "Idle" },
  email: EMAIL,
  onDelete: to(ctx, "confirming"),
  onConfirm: to(ctx, "scheduled"),
  onCancel: to(ctx, "idle"),
  onUndo: to(ctx, "undone"),
  onSendLink: to(ctx, "stepUpSent")
})

export const contAccountDeleteAccountExhibit = defineExhibit({
  id: "cont-account-delete-account",
  title: "DeleteAccount",
  group: "Components",
  kind: "component",
  summary:
    "What deleting takes with it, a fresh sign-in, one red button to confirm, and thirty days in which it can still be called off.",
  code: ["DeleteAccount(h, { key, now, state, email, onDelete, onConfirm, onCancel, onUndo, onSendLink })"],
  variants: [],
  states: [
    { id: "idle", label: "Not asked", description: "What goes, and a plain button to start." },
    {
      id: "confirming",
      label: "Confirming",
      description: "The losses, the date it can be called off by, and the red button."
    },
    { id: "stepUp", label: "Sign in again", description: "The last sign-in is too old, so a link comes first." },
    { id: "stepUpSent", label: "Link sent", description: "Says to open the link, then come back." },
    { id: "scheduled", label: "Scheduled", description: "When it happens, and the way to call it off." },
    { id: "undone", label: "Called off", description: "The account stays, as it was." }
  ],
  surfaces,
  defaultViewport: "tablet",
  coversPage: true,
  renderWeb: (h, ctx) => DeleteAccount(h, deleteAccount(ctx)),
  renderNative: (h, ctx) => IosAccount.DeleteAccount(h, deleteAccount(ctx))
})
