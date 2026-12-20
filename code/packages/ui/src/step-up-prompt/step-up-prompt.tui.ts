import type { OpenTui } from "@effect/ui-opentui"
import { Dialog, Heading, Icon, Pressable, Row, Stack, Text } from "@tutor/design-system/tui"
import {
  stepUpCancel,
  stepUpDialog,
  type StepUpPromptOptions,
  stepUpSend,
  stepUpStatus,
  stepUpTitle,
  stepUpWords
} from "./step-up-prompt.logic.ts"

const Body = <M>(h: OpenTui.Tags<M>, o: StepUpPromptOptions<M>) => {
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

export const StepUpPrompt = <M>(h: OpenTui.Tags<M>, o: StepUpPromptOptions<M>) =>
  o.form === "page"
    ? Stack(h, { gap: 4 }).children(Heading(h, 1).children(stepUpTitle), Body(h, o), Pressable(h, stepUpSend(o)))
    : Dialog(h, stepUpDialog(o), Body(h, o), [Pressable(h, stepUpCancel(o)), Pressable(h, stepUpSend(o))])
