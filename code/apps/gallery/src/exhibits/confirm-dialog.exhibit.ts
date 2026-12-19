import * as Ios from "@tutor/design-system/native"
import { Pressable, Row } from "@tutor/design-system/web"
import type { ConfirmDialogOptions } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { ConfirmDialog } from "@tutor/ui/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"

const confirm = <M>(ctx: RenderContext<M>): ConfirmDialogOptions<M> => ({
  key: `confirm:${ctx.instance}`,
  open: ctx.state !== "closed",
  title: "Delete Meno, Part 1?",
  losses: ["214 reviews", "Your levels on 12 skills", "3 shared links"],
  recovery: "You can't undo this.",
  confirm: "Delete this course",
  working: ctx.state === "working" ? "Deleting" : undefined,
  error: ctx.state === "failed" ? "That didn't work, and nothing was deleted. Try again in a minute." : undefined,
  onConfirm: ctx.onSync({ state: "working" }),
  onClose: ctx.onSync({ state: "closed" })
})

const opener = <M>(ctx: RenderContext<M>) => ({
  label: "Delete this course",
  onPress: ctx.onSync({ state: "open" })
})

export const confirmDialogExhibit = defineExhibit({
  id: "confirm-dialog",
  title: "ConfirmDialog",
  group: "Components",
  kind: "component",
  summary: "Asks before a loss that can't be undone or that reaches other people. Anything else gets Undo instead.",
  code: [
    'ConfirmDialog(h, { key, open, title: "Delete Meno, Part 1?", losses, recovery, confirm, onConfirm, onClose })'
  ],
  variants: [],
  states: [
    { id: "open", label: "Open", description: "What goes, whether it can come back, and Cancel first." },
    { id: "working", label: "Working", description: "The button says so, and neither can be pressed." },
    { id: "failed", label: "Failed", description: "Says what did and didn't happen." },
    { id: "closed", label: "Closed", description: "The button that opens it uses the same words." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "phone",
  coversPage: true,
  renderWeb: (h, ctx) => Row(h).children(Pressable(h, opener(ctx)), ConfirmDialog(h, confirm(ctx))),
  renderNative: (h, ctx) => Ios.Stack(h).children(Ios.Pressable(h, opener(ctx)), IosUi.ConfirmDialog(h, confirm(ctx)))
})
