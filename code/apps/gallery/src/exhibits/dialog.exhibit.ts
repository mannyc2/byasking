import * as Ios from "@tutor/design-system/native"
import { Dialog, Pressable, Stack, Text } from "@tutor/design-system/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"

const loss = "Your levels, the notes you left and 14 sessions go with it."
const recovery = "This can't be undone. Download a copy first if you want to keep them."

const parts = <M>(ctx: RenderContext<M>) => {
  const close = ctx.onSync({ state: "closed" })
  return {
    trigger: { label: "Delete this course", onPress: ctx.onSync({ state: "open" }) },
    dialog: {
      key: `delete:${ctx.instance}`,
      open: ctx.state === "open",
      title: "Delete Meno, Part 1?",
      onClose: close
    },
    cancel: { label: "Cancel", onPress: close },
    confirm: { label: "Delete the course", emphasis: "danger" as const, onPress: close }
  }
}

export const dialogExhibit = defineExhibit({
  id: "dialog",
  title: "Dialog",
  group: "Overlays",
  kind: "primitive",
  summary: "Asks before a loss that can't be undone. It names what goes, and Cancel has focus.",
  code: ['Dialog(h, { key, open, title: "Delete Meno, Part 1?", onClose }, content, [cancel, confirm])'],
  variants: [],
  states: [
    { id: "closed", label: "Closed", description: "The button that asks is never red. The one that does it is." },
    { id: "open", label: "Open", description: "Escape, a press outside and Cancel all mean no." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "phone",
  coversPage: true,
  renderWeb: (h, ctx) => {
    const { cancel, confirm, dialog, trigger } = parts(ctx)
    return Stack(h, { align: "start" }).children(
      Pressable(h, trigger),
      Dialog(
        h,
        dialog,
        Stack(h, { gap: 2 }).children(
          Text(h).children(loss),
          Text(h, { role: "small", tone: "quiet" }).children(recovery)
        ),
        [Pressable(h, cancel).key("cancel"), Pressable(h, confirm).key("confirm")]
      )
    )
  },
  renderNative: (h, ctx) => {
    const { cancel, confirm, dialog, trigger } = parts(ctx)
    return Ios.Stack(h, { align: "start" }).children(
      Ios.Pressable(h, trigger),
      Ios.Dialog(
        h,
        dialog,
        Ios.Stack(h, { gap: 2 }).children(
          Ios.Text(h).children(loss),
          Ios.Text(h, { role: "small", tone: "quiet" }).children(recovery)
        ),
        [Ios.Pressable(h, cancel), Ios.Pressable(h, confirm)]
      )
    )
  }
})
