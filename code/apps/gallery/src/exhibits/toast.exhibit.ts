import * as Ios from "@tutor/design-system/native"
import type { ToastContent, ToastOptions } from "@tutor/design-system/options"
import { Pressable, Stack, Toast } from "@tutor/design-system/web"
import { type Ctx, defineExhibit, type Sync } from "../core/define.ts"

const toasts = (ctx: Ctx): Readonly<Record<string, ToastContent<Sync>>> => {
  const onUndo = ctx.to("none")
  return {
    removed: { id: "removed", text: "Removed from your courses", detail: "Meno, Part 1", removal: true, onUndo },
    changed: { id: "changed", text: "Switched to version 4", detail: "Your levels carried over", onUndo },
    saved: { id: "saved", text: "Link copied" }
  }
}

const options = (ctx: Ctx): ToastOptions<Sync> => ({
  toast: toasts(ctx)[ctx.state] ?? null,
  onClose: ctx.to("none")
})

const triggers = (ctx: Ctx) => [
  { label: "Remove the course", onPress: ctx.to("removed") },
  { label: "Switch to version 4", onPress: ctx.to("changed") },
  { label: "Copy the link", onPress: ctx.to("saved") }
]

export const toastExhibit = defineExhibit({
  id: "toast",
  title: "Toast",
  group: "Overlays",
  summary: "What just happened, and the way back. Anything that can be undone acts at once and says so here.",
  code: [
    'Toast(h, { toast: { id, text: "Removed from your courses", detail: "Meno, Part 1", removal: true, onUndo }, onClose })'
  ],
  states: {
    none: ["Nothing to say", "It's drawn all the same, so a screen reader hears the next one."],
    removed: ["A removal", "Stays ten seconds, and longer while you point at it."],
    changed: ["A change", "Stays six seconds."],
    saved: ["One line", "Nothing to undo, so no button."]
  },
  defaultViewport: "phone",
  coversPage: true,
  renderWeb: (h, ctx) =>
    Stack(h, { gap: 3, align: "start" }).children(
      triggers(ctx).map((trigger) => Pressable(h, trigger).key(trigger.label)),
      Toast(h, options(ctx))
    ),
  renderNative: (h, ctx) =>
    Ios.Stack(h, { gap: 3, align: "start" })
      .style({ flexGrow: 1 })
      .children(
        triggers(ctx).map((trigger) => Ios.Pressable(h, trigger).key(trigger.label)),
        Ios.Toast(h, options(ctx))
      )
})
