import { Appearance } from "@tutor/ui/account/web"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { KeepLook, Look, savedLook } from "../appearance.ts"

const AppearanceMessage = UiSchema.TaggedEnum({
  PickedTheme: { theme: Look.fields.theme },
  PickedPace: { wpm: Schema.Finite },
  PickedMotion: { motion: Look.fields.motion }
})

/** The theme, the tutor's reading pace, and motion. This browser keeps them, and each shows at once. */
export const AppearanceTab = Html.component({
  name: "AppearanceTab",
  model: Look,
  message: AppearanceMessage
}).make({
  init: () => savedLook(() => globalThis.localStorage),
  update: {
    PickedTheme: ($, { theme }) => {
      const look = { ...$.model, theme }
      return $.evolve(look).run(KeepLook.make(look))
    },
    PickedPace: ($, { wpm }) => {
      const look = { ...$.model, wpm }
      return $.evolve(look).run(KeepLook.make(look))
    },
    PickedMotion: ($, { motion }) => {
      const look = { ...$.model, motion }
      return $.evolve(look).run(KeepLook.make(look))
    }
  },
  view: (h, look) =>
    Appearance(h, {
      key: "appearance",
      theme: look.theme,
      wpm: look.wpm,
      motion: look.motion,
      onTheme: (theme) => AppearanceMessage.PickedTheme({ theme }),
      onPace: (wpm) => AppearanceMessage.PickedPace({ wpm }),
      onMotion: (motion) => AppearanceMessage.PickedMotion({ motion })
    })
})
