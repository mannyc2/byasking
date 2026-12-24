import { Appearance } from "@tutor/ui/account/web"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { Look } from "@tutor/client/look"
import { KeepLook, savedLook } from "../appearance.ts"

const AppearanceMessage = UiSchema.TaggedEnum({
  PickedTheme: { theme: Look.fields.theme },
  PickedMotion: { motion: Look.fields.motion }
})

/** The theme, and motion. This browser keeps them, and each shows at once. */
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
    PickedMotion: ($, { motion }) => {
      const look = { ...$.model, motion }
      return $.evolve(look).run(KeepLook.make(look))
    }
  },
  view: (h, look) =>
    Appearance(h, {
      key: "appearance",
      theme: look.theme,
      motion: look.motion,
      onTheme: (theme) => AppearanceMessage.PickedTheme({ theme }),
      onMotion: (motion) => AppearanceMessage.PickedMotion({ motion })
    })
})
