/** What this terminal's sign-in can't do or see, and the page of the website that can. */
import { OpenTui, OpenTuiCommand } from "@effect/ui-opentui"
import { Command as Copyable, Pressable, Row, Stack, Text } from "@tutor/design-system/tui"
import { Effect, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Browser } from "../browser.ts"
import { Server } from "../config.ts"

const NO_BROWSER = "No browser here could open it. Open this address on a device you're signed in on."
const OPENED = "It's open in your browser. Come back here once you're done."

/** Where the learner was sent: open in their browser, or an address to copy when no browser here could show it. */
export const Away = Schema.Struct({ url: Schema.String, opened: Schema.Boolean })
export type Away = typeof Away.Type

/** Opens a page of the website in the learner's browser. */
export class OpenSite extends Command.Service<OpenSite>()("tutor/tui/OpenSite", {
  args: { path: Schema.String },
  success: Away,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const { origin } = yield* Server
      const browser = yield* Browser
      return ({ path }) => {
        const url = `${origin}${path}`
        return Effect.map(browser.open(url), (opened) => ({ url, opened }))
      }
    })
  )
}

/** Copies the address, and says `copied` once the terminal has it. */
export const copyAddress = <M>({ url }: Away, copied: M) =>
  OpenTuiCommand.WriteClipboardText.make({ text: url }).pipe(
    Command.map(({ status }) => (status === "written" || status === "sent" ? copied : Component.noop))
  )

export const AwayWords = <M>(
  h: OpenTui.Tags<M>,
  { opened, url }: Away,
  o: { readonly label: string; readonly copied: boolean; readonly onCopy: M }
) =>
  opened
    ? Text(h).attr("role", "status").children(OPENED)
    : Stack(h, { gap: 1 }).children(
        Text(h).children(NO_BROWSER),
        Copyable(h, { label: o.label, command: url, copied: o.copied, onCopy: o.onCopy })
      )

const Message = UiSchema.TaggedEnum({
  PressedOpen: {},
  Opened: { url: Schema.String, opened: Schema.Boolean },
  PressedCopy: {},
  Copied: {}
})

/** Says what is done on the website, and takes the learner to it. */
export const OnTheWeb = OpenTui.component({
  name: "OnTheWeb",
  props: Schema.Struct({
    /** What's there, as a sentence: "Tokens are made and revoked on the website." */
    says: Schema.String,
    /** The page that has it: `/settings?tab=connections`. */
    path: Schema.String
  }),
  model: Schema.Struct({ away: Schema.NullOr(Away), copied: Schema.Boolean }),
  message: Message
}).make({
  init: () => ({ away: null, copied: false }),
  update: {
    PressedOpen: ($) =>
      $.evolve({ away: null, copied: false }).run(
        OpenSite.make({ path: $.props.path }).pipe(Command.map((away) => Message.Opened(away)))
      ),
    Opened: ($, away) => $.evolve({ away }),
    PressedCopy: ($) => ($.model.away === null ? $.model : $.run(copyAddress($.model.away, Message.Copied()))),
    Copied: ($) => $.evolve({ copied: true })
  },
  view: (h, { away, copied }) =>
    Stack(h, { gap: 4 }).children(
      Stack(h, { gap: 1 }).children(
        Text(h).children(h.props.says),
        Text(h, { tone: "quiet" }).children(
          "This terminal's sign-in can read your courses and record sessions, no more."
        )
      ),
      Row(h).children(Pressable(h, { label: "Open the website", onPress: Message.PressedOpen() })),
      away !== null && AwayWords(h, away, { label: "The page on the website", copied, onCopy: Message.PressedCopy() })
    )
})
