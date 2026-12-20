import type { OpenTui } from "@effect/ui-opentui"
import { ChoiceGroup, Command, Dialog, Pressable, Stack, Text } from "@tutor/design-system/tui"
import { LiveDot } from "../agent-activity/agent-activity.tui.ts"
import { connectAgent, type ConnectAgentOptions, waitingWords, wayChoices } from "./connect-agent.logic.ts"

export const ConnectAgent = <M>(h: OpenTui.Tags<M>, o: ConnectAgentOptions<M>) => {
  const { actions, arrived, command, dialog, how } = connectAgent(o)
  return Dialog(
    h,
    dialog,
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
        : Text(h).children(arrived)
    ),
    actions.map((action, i) => Pressable(h, action).key(`${i}:${action.label}`))
  )
}
