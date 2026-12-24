import * as IosUi from "@tutor/ui/native"
import { ConfirmDialog } from "@tutor/ui/web"
import { defineExhibit, type Sync } from "../core/define.ts"
import { drawnBehind } from "../core/draw.ts"

export const confirmDialogExhibit = defineExhibit({
  id: "confirm-dialog",
  title: "ConfirmDialog",
  group: "Components",
  summary: "Asks before a loss that can't be undone or that reaches other people. Anything else gets Undo instead.",
  code: [
    'ConfirmDialog(h, { key, open, title: "Delete Meno, Part 1?", losses, recovery, confirm, onConfirm, onClose })'
  ],
  states: {
    open: ["Open", "What goes, whether it can come back, and Cancel first."],
    working: ["Working", "The button says so, and neither can be pressed."],
    failed: ["Failed", "Says what did and didn't happen."],
    closed: ["Closed", "The button that opens it uses the same words."]
  },
  defaultViewport: "phone",
  coversPage: true,
  ...drawnBehind(
    (ctx) => ({ label: "Delete this course", onPress: ctx.to("open") }),
    ConfirmDialog<Sync>,
    IosUi.ConfirmDialog,
    (ctx) => ({
      key: ctx.key("confirm"),
      open: ctx.state !== "closed",
      title: "Delete Meno, Part 1?",
      losses: ["214 reviews", "Your levels on 12 skills", "3 shared links"],
      recovery: "You can't undo this.",
      confirm: "Delete this course",
      working: ctx.state === "working" ? "Deleting" : undefined,
      error: ctx.state === "failed" ? "That didn't work, and nothing was deleted. Try again in a minute." : undefined,
      onConfirm: ctx.to("working"),
      onClose: ctx.to("closed")
    })
  )
})
