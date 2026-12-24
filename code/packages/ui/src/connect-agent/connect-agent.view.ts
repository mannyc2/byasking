import type { PressableOptions } from "@tutor/design-system/options"
import type { Content, Kit } from "../kit/kit.ts"
import { connectAgent, type ConnectAgentOptions, waitingWords, wayChoices } from "./connect-agent.logic.ts"

export const ConnectAgent = <M>(
  Ui: Kit<M>,
  o: ConnectAgentOptions<M>,
  button: (action: PressableOptions<M>, key: string) => Content<M> = (action, key) => Ui.Pressable(action).key(key)
) => {
  const { actions, arrived, command, dialog, how } = connectAgent(o)
  const waiting = o.agent === undefined
  return Ui.Dialog(
    dialog,
    Ui.Stack({ gap: 4 }).children(
      waiting && [
        Ui.ChoiceGroup({
          key: `${o.key}:way`,
          label: "Which agent do you use?",
          layout: "segmented",
          value: o.way,
          choices: wayChoices,
          onPick: o.onPick
        }),
        Ui.Text().key("how").children(how),
        Ui.Command(command).key("command"),
        Ui.Span({ role: "small", tone: "quiet" }).key("waiting").children(waitingWords)
      ],
      // On the web it's there from the start, so the words are heard when an agent comes. VoiceOver needs no place kept.
      (Ui.surface === "web" || !waiting) && Ui.Announce({ key: "arrived", text: arrived }),
      Ui.surface === "tui" && !waiting && Ui.Text().children(arrived)
    ),
    actions.map((action, i) => button(action, `${i}:${action.label}`))
  )
}
