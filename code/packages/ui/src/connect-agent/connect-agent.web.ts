import { ChoiceGroup, Command, Dialog, Pressable, Stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { LiveDot } from "../agent-activity/agent-activity.web.ts"
import {
  connectAgent,
  type ConnectAgentOptions,
  connectIntro,
  waitingWords,
  wayChoices
} from "./connect-agent.logic.ts"

export const ConnectAgent = <M>(h: Html.H<M>, o: ConnectAgentOptions<M>) => {
  const { actions, command, dialog, how } = connectAgent(o)
  return Dialog(
    h,
    dialog,
    o.agent === undefined
      ? Stack(h, { gap: 4 }).children(
          Text(h, { tone: "quiet" }).children(connectIntro),
          ChoiceGroup(h, {
            key: `${o.key}:way`,
            label: "Which agent do you use?",
            layout: "segmented",
            value: o.way,
            choices: wayChoices,
            onPick: o.onPick
          }),
          Text(h).children(how),
          Command(h, command),
          LiveDot(h, { words: waitingWords, connecting: true })
        )
      : Text(h, { tone: "quiet" }).attr("role", "status").children(o.next.words),
    actions.map((action) => Pressable(h, action).key(action.label))
  )
}
