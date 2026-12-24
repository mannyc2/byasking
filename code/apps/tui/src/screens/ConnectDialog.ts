/** How to let an agent in. It goes on asking whether one has come, and says so when it does. */
import { OpenTui, OpenTuiCommand } from "@effect/ui-opentui"
import { connectText, ConnectWay } from "@tutor/ui/logic"
import { ConnectAgent } from "@tutor/ui/tui"
import { Effect, Option, Schema, Stream } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { GetAgents } from "@tutor/client/reads"

const Message = UiSchema.TaggedEnum({
  PickedWay: { way: ConnectWay },
  PressedCopy: {},
  Copied: {},
  CopyFaded: {},
  Waited: {},
  PressedClose: {}
})

const Closed = UiSchema.TaggedEnum({ Closed: {} })

/** `switch`, so a second copy starts its own two seconds instead of losing them to the first one's. */
const Fade = Command.make("FadeCopied", { mode: "switch" }, () =>
  Effect.as(Effect.sleep("2 seconds"), Message.CopyFaded())
)

const AskAgain = Command.make("AskForAgents", {}, () => Effect.as(GetAgents.invalidate(), Component.noop))

const everyTenSeconds = Stream.fromEffect(Effect.sleep("10 seconds")).pipe(
  Stream.forever,
  Stream.map(() => Message.Waited())
)

export const ConnectDialog = OpenTui.component({
  name: "ConnectDialog",
  props: Schema.Struct({ open: Schema.Boolean, next: Schema.String }),
  model: Schema.Struct({ way: ConnectWay, copied: Schema.Boolean }),
  message: Message,
  events: Closed,
  queries: { agents: { query: GetAgents, args: () => ({}) } }
}).make({
  init: () => ({ way: "claude_code", copied: false }),
  update: {
    PickedWay: ($, { way }) => $.evolve({ way, copied: false }),
    PressedCopy: ($) =>
      Option.match(AsyncResult.value($.queries.agents), {
        onNone: () => $.model,
        onSome: ({ address }) =>
          $.run(
            OpenTuiCommand.WriteClipboardText.make({ text: connectText({ way: $.model.way, address }) }).pipe(
              Command.map(({ status }) =>
                status === "written" || status === "sent" ? Message.Copied() : Component.noop
              )
            )
          )
      }),
    Copied: ($) => $.evolve({ copied: true }).run(Fade.make()),
    CopyFaded: ($) => $.evolve({ copied: false }),
    // A slow answer is still on its way, and asking again would start it over.
    Waited: ($) => ($.queries.agents.waiting ? $.model : $.run(AskAgain.make())),
    PressedClose: ($) => $.emit(Closed.Closed())
  },
  // Only an answer of nobody is worth asking about again.
  subscriptions: ({ props, queries: { agents } }) => [
    props.open &&
      AsyncResult.isSuccess(agents) &&
      agents.value.agents.length === 0 &&
      Subscription.make("agents", everyTenSeconds)
  ],
  view: (h, { copied, way }) =>
    h.box.children(
      Option.match(AsyncResult.value(h.queries.agents), {
        onNone: () => null,
        onSome: ({ address, agents }) =>
          ConnectAgent(h, {
            key: "connect",
            open: h.props.open,
            way,
            address,
            copied,
            agent: agents[0],
            next: { words: h.props.next },
            onPick: (picked) => Message.PickedWay({ way: picked }),
            onCopy: Message.PressedCopy(),
            onClose: Message.PressedClose()
          })
      })
    )
})
