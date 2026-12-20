/**
 * Light or dark, how fast the tutor's words come out, and whether things
 * move. Each change shows at once: iOS redraws in the theme, the phone keeps
 * the look for the next launch, and the server keeps it for the other apps.
 */
import { Native } from "@effect/ui-native"
import { Box, ChoiceGroup, Stack, Text } from "@tutor/design-system/native"
import { Slider } from "@tutor/design-system/native/extra"
import { motion as motionTokens } from "@tutor/design-system/tokens"
import {
  type AppearanceOptions,
  clampPace,
  motionGuess,
  paceSlider,
  previewCaption,
  themeGroup
} from "@tutor/ui/account/logic"
import { Caption, StatedGuess } from "@tutor/ui/native"
import { Layer, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { AppearanceLive, KeepLook, Look, RestoreLook, Theme } from "../../services/appearance.ts"
import { SaveSettings, SettingsLive } from "../../services/settings.ts"
import { Loading } from "../parts.ts"

const Motion = Look.fields.motion

const AppearanceMessage = UiSchema.TaggedEnum({
  Restored: { look: Look },
  PickedTheme: { theme: Theme },
  Paced: { wpm: Schema.Finite },
  PickedMotion: { motion: Motion }
})
type AppearanceMessage = typeof AppearanceMessage.Type

/** The server's pace: `null` for the design's usual one, so a change to the usual follows it. */
const paceOf = (wpm: number) => (clampPace(wpm) === motionTokens.readingWpm ? null : clampPace(wpm))

/** Keeps the look with the account. Offline, or refused, the phone's copy still holds, so nothing is said. */
const sync = (look: Look) =>
  SaveSettings.make({ appearance: { theme: look.theme, motion: look.motion, pace: paceOf(look.wpm) } }).pipe(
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
      Paced: ($, { wpm }) => {
        if ($.model === null || $.model.wpm === clampPace(wpm)) return $.model
        const look = { ...$.model, wpm: clampPace(wpm) }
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
        wpm: model.wpm,
        motion: model.motion,
        onTheme: (theme) => AppearanceMessage.PickedTheme({ theme }),
        onPace: (wpm) => AppearanceMessage.Paced({ wpm }),
        onMotion: (motion) => AppearanceMessage.PickedMotion({ motion })
      }
      return Stack(h, { gap: 6 }).children(
        ChoiceGroup(h, themeGroup(o)),
        Stack(h, { gap: 3 }).children(
          Slider(h, paceSlider(o)),
          Box(h, { pad: 5, surface: "surface", line: true, radius: 2 }).children(Caption(h, previewCaption(o)))
        ),
        StatedGuess(h, motionGuess(o)),
        Text(h, { role: "small", tone: "quiet" }).children("Kept on this iPhone, and with your account.")
      )
    }
  })
  .pipe(Component.provide(Layer.mergeAll(AppearanceLive, SettingsLive)))
