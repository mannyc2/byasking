/**
 * Light or dark, and whether things move. Each change shows at once: iOS
 * redraws in the theme, the phone keeps the look for the next launch, and the
 * server keeps it for the other apps.
 */
import { Native } from "@effect/ui-native"
import { Look } from "@tutor/client/look"
import { ChoiceGroup, Stack } from "@tutor/design-system/native"
import { type AppearanceOptions, motionGroup, themeGroup } from "@tutor/ui/account/logic"
import { Layer, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { AppearanceLive, KeepLook, RestoreLook } from "../../services/appearance.ts"
import { SettingsLive } from "../../services/settings.ts"
import { Loading } from "../parts.ts"
import { SaveSettings } from "@tutor/client/settings"

const AppearanceMessage = UiSchema.TaggedEnum({
  Restored: { look: Look },
  PickedTheme: { theme: Look.fields.theme },
  PickedMotion: { motion: Look.fields.motion }
})
type AppearanceMessage = typeof AppearanceMessage.Type

/**
 * Keeps the look with the account. Captions use the design's usual pace, so one an older version saved is cleared.
 * Offline, or refused, the phone's copy still holds, so nothing is said.
 */
const sync = (look: Look) =>
  SaveSettings.make({ appearance: { theme: look.theme, motion: look.motion, pace: null } }).pipe(
    Command.match({ onSuccess: () => Component.noop, onFailure: () => Component.noop })
  )

export const AppearanceSection = Native.component({
  name: "AppearanceSection",
  /** `null` until the look this phone keeps is read. */
  model: Schema.NullOr(Look),
  message: AppearanceMessage
})
  .make({
    init: ($) => $.set(null).run(RestoreLook.make().pipe(Command.map((look) => AppearanceMessage.Restored({ look })))),
    update: {
      Restored: ($, { look }) => look,
      PickedTheme: ($, { theme }) => {
        if ($.model === null || $.model.theme === theme) return $.model
        const look = { ...$.model, theme }
        return $.set(look).run(KeepLook.make(look).pipe(Command.asNoop)).run(sync(look))
      },
      PickedMotion: ($, { motion }) => {
        if ($.model === null || $.model.motion === motion) return $.model
        const look = { ...$.model, motion }
        return $.set(look).run(KeepLook.make(look).pipe(Command.asNoop)).run(sync(look))
      }
    },
    view: (h, model) => {
      if (model === null) return Loading(h, "Loading your appearance.")
      const o: AppearanceOptions<AppearanceMessage> = {
        key: "appearance",
        theme: model.theme,
        motion: model.motion,
        onTheme: (theme) => AppearanceMessage.PickedTheme({ theme }),
        onMotion: (motion) => AppearanceMessage.PickedMotion({ motion })
      }
      return Stack(h, { gap: 6 }).children(ChoiceGroup(h, themeGroup(o)), ChoiceGroup(h, motionGroup(o)))
    }
  })
  .pipe(Component.provide(Layer.mergeAll(AppearanceLive, SettingsLive)))
