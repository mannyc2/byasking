import * as Ios from "@tutor/design-system/native"
import type { AnnounceOptions, PressableOptions } from "@tutor/design-system/options"
import { Announce, Pressable, Stack, Text } from "@tutor/design-system/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"

const said: Readonly<Record<string, AnnounceOptions>> = {
  moved: { text: "Moved to step 3 of 5." },
  lost: { text: "The connection was lost. Your answer is kept.", urgent: true }
}

const announced = (ctx: RenderContext<unknown>): AnnounceOptions => said[ctx.state] ?? { text: "" }

const next = <M>(ctx: RenderContext<M>): PressableOptions<M> => ({
  label: "Next step",
  onPress: ctx.onSync({ state: "moved" })
})

/** The exhibit writes out what is otherwise only heard. */
const heard = (ctx: RenderContext<unknown>) => {
  const { text, urgent } = announced(ctx)
  if (text === "") return "A screen reader says nothing yet."
  return `A screen reader says${urgent === true ? " at once" : ""}: “${text}”`
}

export const announceExhibit = defineExhibit({
  id: "announce",
  title: "Announce",
  group: "Primitives",
  kind: "primitive",
  summary: "A change only screen readers hear, when nothing they're on says it. It draws nothing.",
  code: ["Announce(h, { text: moved })", 'Announce(h, { text: "The connection was lost.", urgent: true })'],
  variants: [],
  states: [
    { id: "quiet", label: "Quiet", description: "There from the start with no words, so its first ones are heard." },
    { id: "moved", label: "Said", description: "Waits for the screen reader to finish its sentence." },
    { id: "lost", label: "Urgent", description: "Interrupts. Only for what can't wait." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "phone",
  renderWeb: (h, ctx) =>
    Stack(h, { gap: 3, align: "start" }).children(
      Pressable(h, next(ctx)),
      Text(h, { role: "small", tone: "muted" }).attr("aria-hidden", "true").children(heard(ctx)),
      Announce(h, announced(ctx))
    ),
  renderNative: (h, ctx) =>
    Ios.Stack(h, { gap: 3 }).children(
      Ios.Pressable(h, next(ctx)),
      Ios.Text(h, { role: "small", tone: "muted" }).children(heard(ctx)),
      Ios.Announce(h, announced(ctx))
    )
})
