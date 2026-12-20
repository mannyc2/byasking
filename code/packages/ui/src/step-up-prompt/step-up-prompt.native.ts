import type { Native } from "@effect/ui-native"
import { Dialog, Heading, Icon, Pressable, Row, Stack, Text } from "@tutor/design-system/native"
import {
  stepUpCancel,
  stepUpDialog,
  type StepUpPromptOptions,
  stepUpSend,
  stepUpStatus,
  stepUpTitle,
  stepUpWords
} from "./step-up-prompt.logic.ts"
import { Status } from "../sign-in-form/status.native.ts"

const Body = <M>(h: Native.Tags<M>, o: StepUpPromptOptions<M>) => {
  const { how, why } = stepUpWords(o)
  const failed = o.state._tag === "Failed"
  return Stack(h, { gap: 3 }).children(
    Text(h).children(why),
    Text(h, { tone: "quiet" }).children(how),
    (o.state._tag === "Sent" || failed) &&
      Row(h, { gap: 2, align: "start" }).children(
        Icon(h, { name: failed ? "notice" : "check" }),
        Text(h).style({ flexShrink: 1 }).children(stepUpStatus(o))
      ),
    Status(h, `${o.key}:status`, { text: stepUpStatus(o), urgent: failed })
  )
}

export const StepUpPrompt = <M>(h: Native.Tags<M>, o: StepUpPromptOptions<M>) =>
  o.form === "page"
    ? Stack(h, { gap: 5 }).children(Heading(h, 1).children(stepUpTitle), Body(h, o), Pressable(h, stepUpSend(o)))
    : Dialog(h, stepUpDialog(o), Body(h, o), [Pressable(h, stepUpCancel(o)), Pressable(h, stepUpSend(o))])
