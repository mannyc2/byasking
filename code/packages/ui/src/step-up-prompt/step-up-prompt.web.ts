import { Announce, Dialog, Heading, Icon, Pressable, Row, Stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import {
  stepUpCancel,
  stepUpDialog,
  type StepUpPromptOptions,
  stepUpSend,
  stepUpStatus,
  stepUpTitle,
  stepUpWords
} from "./step-up-prompt.logic.ts"

const Body = <M>(h: Html.H<M>, o: StepUpPromptOptions<M>) => {
  const { how, why } = stepUpWords(o)
  const failed = o.state._tag === "Failed"
  return Stack(h, { gap: 3 }).children(
    Text(h).children(why),
    Text(h, { tone: "quiet" }).children(how),
    (o.state._tag === "Sent" || failed) &&
      Row(h, { gap: 2, align: "start" }).children(
        Icon(h, { name: failed ? "notice" : "check" }),
        Text(h).children(stepUpStatus(o))
      )
  )
}

export const StepUpPrompt = <M>(h: Html.H<M>, o: StepUpPromptOptions<M>) => {
  const announce = Announce(h, { text: stepUpStatus(o), urgent: o.state._tag === "Failed" })
  if (o.form === "page") {
    return Stack(h, { gap: 5 })
      .class("c-auth-form")
      .children(
        Heading(h, 1).children(stepUpTitle),
        Body(h, o),
        Pressable(h, stepUpSend(o)).class("c-auth-submit"),
        announce
      )
  }
  return Dialog(h, stepUpDialog(o), Stack(h).children(Body(h, o), announce), [
    Pressable(h, stepUpCancel(o)),
    Pressable(h, stepUpSend(o))
  ])
}
