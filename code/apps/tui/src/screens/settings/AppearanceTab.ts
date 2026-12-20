import { OpenTui } from "@effect/ui-opentui"
import { Stack } from "@tutor/design-system/tui"
import { Appearance } from "@tutor/ui/account/tui"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { DEFAULT_LOOK, GetLook, KeepLook, Look } from "../../look.ts"
import { Problem } from "../parts.ts"

const Message = UiSchema.TaggedEnum({
  PickedTheme: { theme: Look.fields.theme },
  PickedPace: { wpm: Schema.Finite },
  PickedMotion: { motion: Look.fields.motion },
  FailedKeep: {}
})

const keep = (look: Look) =>
  KeepLook.make(look).pipe(Command.match({ onSuccess: () => Component.noop, onFailure: () => Message.FailedKeep() }))

const lookOf = ({ look }: { readonly look: AsyncResult.AsyncResult<Look, unknown> }) =>
  Option.getOrElse(AsyncResult.value(look), () => DEFAULT_LOOK)

/** The theme, the tutor's reading pace, and motion. This machine keeps them, and each shows at once. */
export const AppearanceTab = OpenTui.component({
  name: "AppearanceTab",
  model: Schema.Struct({ unkept: Schema.Boolean }),
  message: Message,
  queries: { look: { query: GetLook, args: () => ({}) } }
}).make({
  init: () => ({ unkept: false }),
  update: {
    PickedTheme: ($, { theme }) => $.evolve({ unkept: false }).run(keep({ ...lookOf($.queries), theme })),
    PickedPace: ($, { wpm }) => $.evolve({ unkept: false }).run(keep({ ...lookOf($.queries), wpm })),
    PickedMotion: ($, { motion }) => $.evolve({ unkept: false }).run(keep({ ...lookOf($.queries), motion })),
    FailedKeep: ($) => $.evolve({ unkept: true })
  },
  view: (h, { unkept }) => {
    const look = lookOf(h.queries)
    return Stack(h, { gap: 4 }).children(
      Appearance(h, {
        key: "appearance",
        theme: look.theme,
        wpm: look.wpm,
        motion: look.motion,
        onTheme: (theme) => Message.PickedTheme({ theme }),
        onPace: (wpm) => Message.PickedPace({ wpm }),
        onMotion: (motion) => Message.PickedMotion({ motion })
      }),
      Problem(h, unkept ? "This couldn't be saved on this machine, so it lasts until you quit." : null)
    )
  }
})
