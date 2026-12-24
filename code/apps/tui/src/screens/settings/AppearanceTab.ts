import { OpenTui } from "@effect/ui-opentui"
import { Stack } from "@tutor/design-system/tui"
import { Appearance } from "@tutor/ui/account/tui"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { DEFAULT_LOOK, Look } from "@tutor/client/look"
import { GetLook, KeepLook } from "../../look.ts"
import { Problem } from "../parts.ts"

const Message = UiSchema.TaggedEnum({
  PickedTheme: { theme: Look.fields.theme },
  PickedMotion: { motion: Look.fields.motion },
  FailedKeep: {}
})

const keep = (look: Look) =>
  KeepLook.make(look).pipe(Command.match({ onSuccess: () => Component.noop, onFailure: () => Message.FailedKeep() }))

const lookOf = ({ look }: { readonly look: AsyncResult.AsyncResult<Look, unknown> }) =>
  Option.getOrElse(AsyncResult.value(look), () => DEFAULT_LOOK)

/** The theme, and motion. This machine keeps them, and each shows at once. */
export const AppearanceTab = OpenTui.component({
  name: "AppearanceTab",
  model: Schema.Struct({ unkept: Schema.Boolean }),
  message: Message,
  queries: { look: { query: GetLook, args: () => ({}) } }
}).make({
  init: () => ({ unkept: false }),
  update: {
    PickedTheme: ($, { theme }) => $.evolve({ unkept: false }).run(keep({ ...lookOf($.queries), theme })),
    PickedMotion: ($, { motion }) => $.evolve({ unkept: false }).run(keep({ ...lookOf($.queries), motion })),
    FailedKeep: ($) => $.evolve({ unkept: true })
  },
  view: (h, { unkept }) => {
    const look = lookOf(h.queries)
    return Stack(h, { gap: 4 }).children(
      Appearance(h, {
        key: "appearance",
        theme: look.theme,
        motion: look.motion,
        onTheme: (theme) => Message.PickedTheme({ theme }),
        onMotion: (motion) => Message.PickedMotion({ motion })
      }),
      Problem(h, unkept ? "This couldn't be saved on this machine, so it lasts until you quit." : null)
    )
  }
})
