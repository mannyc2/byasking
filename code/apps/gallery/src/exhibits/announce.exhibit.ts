import * as Ios from "@tutor/design-system/native"
import type { AnnounceOptions } from "@tutor/design-system/options"
import { Announce, Pressable, Stack, Text } from "@tutor/design-system/web"
import { type Ctx, defineExhibit } from "../core/define.ts"

const said: Readonly<Record<string, AnnounceOptions>> = {
  moved: { text: "Moved to step 3 of 5." },
  lost: { text: "The connection was lost. Your answer is kept.", urgent: true }
}

const announced = (ctx: Ctx): AnnounceOptions => said[ctx.state] ?? { text: "" }

const next = (ctx: Ctx) => ({ label: "Next step", onPress: ctx.to("moved") })

/** The exhibit writes out what is otherwise only heard. */
const heard = (ctx: Ctx) => {
  const { text, urgent } = announced(ctx)
  if (text === "") return "A screen reader says nothing yet."
  return `A screen reader says${urgent === true ? " at once" : ""}: “${text}”`
}

export const announceExhibit = defineExhibit({
  id: "announce",
  title: "Announce",
  group: "Primitives",
  summary: "A change only screen readers hear, when nothing they're on says it. It draws nothing.",
  code: ["Announce(h, { text: moved })", 'Announce(h, { text: "The connection was lost.", urgent: true })'],
  states: {
    quiet: ["Quiet", "There from the start with no words, so its first ones are heard."],
    moved: ["Said", "Waits for the screen reader to finish its sentence."],
    lost: ["Urgent", "Interrupts. Only for what can't wait."]
  },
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
