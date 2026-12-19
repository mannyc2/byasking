import * as Ios from "@tutor/design-system/native"
import type { ToastContent, ToastOptions } from "@tutor/design-system/options"
import { Pressable, Stack, Toast } from "@tutor/design-system/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"

const contentFor = <M>(ctx: RenderContext<M>): ToastContent<M> | null => {
  const onUndo = ctx.onSync({ state: "none" })
  switch (ctx.state) {
    case "removed":
      return { id: "removed", text: "Removed from your courses", detail: "Meno, Part 1", removal: true, onUndo }
    case "changed":
      return { id: "changed", text: "Switched to version 4", detail: "Your levels carried over", onUndo }
    case "saved":
      return { id: "saved", text: "Link copied" }
    default:
      return null
  }
}

const options = <M>(ctx: RenderContext<M>): ToastOptions<M> => ({
  toast: contentFor(ctx),
  onClose: ctx.onSync({ state: "none" })
})

const triggers = <M>(ctx: RenderContext<M>) => [
  { label: "Remove the course", onPress: ctx.onSync({ state: "removed" }) },
  { label: "Switch to version 4", onPress: ctx.onSync({ state: "changed" }) },
  { label: "Copy the link", onPress: ctx.onSync({ state: "saved" }) }
]

export const toastExhibit = defineExhibit({
  id: "toast",
  title: "Toast",
  group: "Overlays",
  kind: "primitive",
  summary: "What just happened, and the way back. Anything that can be undone acts at once and says so here.",
  code: [
    'Toast(h, { toast: { id, text: "Removed from your courses", detail: "Meno, Part 1", removal: true, onUndo }, onClose })'
  ],
  variants: [],
  states: [
    {
      id: "none",
      label: "Nothing to say",
      description: "It's drawn all the same, so a screen reader hears the next one."
    },
    { id: "removed", label: "A removal", description: "Stays ten seconds, and longer while you point at it." },
    { id: "changed", label: "A change", description: "Stays six seconds." },
    { id: "saved", label: "One line", description: "Nothing to undo, so no button." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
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
