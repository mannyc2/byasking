import { Announce, ChoiceGroup, Command, Dialog, Pressable, Stack, Text } from "@tutor/design-system/web"
import { Effect } from "effect"
import { Component, Mount } from "effect/ui"
import type { Html } from "effect/ui/html"
import { LiveDot } from "../agent-activity/agent-activity.web.ts"
import { connectAgent, type ConnectAgentOptions, waitingWords, wayChoices } from "./connect-agent.logic.ts"

/**
 * What to do next takes focus as it arrives, since what had focus left with
 * the waiting controls. Focus that is somewhere, such as on Close as the
 * dialog opens, stays there.
 */
const TakeFocus = Mount.make("ConnectAgent.TakeFocus", {}, (node: HTMLElement) =>
  Effect.sync(() => {
    const active = node.ownerDocument.activeElement
    if (active === null || active === node.ownerDocument.body || active === node.closest("[role='dialog']")) {
      node.focus()
    }
    return Component.noop
  })
)

export const ConnectAgent = <M>(h: Html.H<M>, o: ConnectAgentOptions<M>) => {
  const { actions, arrived, command, dialog, how } = connectAgent(o)
  return Dialog(
    h,
    dialog,
    Stack(h, { gap: 4 }).children(
      o.agent === undefined && [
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
      ],
      // There from the start, so the words are heard when an agent comes.
      Announce(h, { text: arrived }).key("arrived")
    ),
    actions.map((action, i) => Pressable(h, action).key(`${i}:${action.label}`).onMount(TakeFocus()))
  )
}
