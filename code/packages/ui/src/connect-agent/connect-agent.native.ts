import type { Native } from "@effect/ui-native"
import { Announce, ChoiceGroup, Command, Dialog, Pressable, Stack, Text } from "@tutor/design-system/native"
import { LiveDot } from "../agent-activity/agent-activity.native.ts"
import {
  connectAgent,
  type ConnectAgentOptions,
  connectIntro,
  waitingWords,
  wayChoices
} from "./connect-agent.logic.ts"

export const ConnectAgent = <M>(h: Native.Tags<M>, o: ConnectAgentOptions<M>) => {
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
      : Stack(h).children(
          Text(h, { tone: "quiet" }).children(o.next.words),
          Announce(h, { text: `${dialog.title}. ${o.next.words}` })
        ),
    actions.map((action) => Pressable(h, action).key(action.label))
  )
}
