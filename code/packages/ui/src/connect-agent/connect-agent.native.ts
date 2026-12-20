import type { Native } from "@effect/ui-native"
import { Announce, ChoiceGroup, Command, Dialog, Pressable, Stack, Text } from "@tutor/design-system/native"
import { LiveDot } from "../agent-activity/agent-activity.native.ts"
import { connectAgent, type ConnectAgentOptions, waitingWords, wayChoices } from "./connect-agent.logic.ts"

export const ConnectAgent = <M>(h: Native.Tags<M>, o: ConnectAgentOptions<M>) => {
  const { actions, arrived, command, dialog, how } = connectAgent(o)
  return Dialog(
    h,
    dialog,
    // VoiceOver speaks when the announcement arrives, so unlike the web it needs no place kept for it.
    Stack(h, { gap: 4 }).children(
      o.agent === undefined
        ? [
            ChoiceGroup(h, {
              key: `${o.key}:way`,
              label: "Which agent do you use?",
              layout: "segmented",
              value: o.way,
              choices: wayChoices,
              onPick: o.onPick
            }),
            Text(h).key("how").children(how),
            Command(h, command).key("command"),
            LiveDot(h, { words: waitingWords, connecting: true }).key("waiting")
          ]
        : Announce(h, { text: arrived })
    ),
    actions.map((action, i) => Pressable(h, action).key(`${i}:${action.label}`))
  )
}
