/**
 * How the app looks on this phone: the theme, and whether things move. The theme goes to iOS, which redraws every colour,
 * since each one is a light and dark pair; the rest is read by the screens.
 */
import { Appearance } from "@effect/ui-native/kit"
import { DEFAULT_LOOK, Look } from "@tutor/client/look"
import { Effect, Layer } from "effect"
import { Command } from "effect/ui"
import { Preferences, readSaved, writeSaved } from "./storage.ts"

/** Where the look is kept, so the next launch opens in it. */
export const LOOK_KEY = "tutor:appearance"

/** What iOS is told: a theme of the app's own, or the system's. */
export const schemeOf = (theme: Look["theme"]): "light" | "dark" | "auto" => (theme === "system" ? "auto" : theme)

/** The look this phone keeps, or the default. */
export const savedLook = readSaved(Look, LOOK_KEY, DEFAULT_LOOK)

/** Tells iOS the theme. A device that refuses keeps the system's, which is still a theme with both colours. */
export const showLook = (look: Look) => Effect.ignore(Appearance.setColorScheme(schemeOf(look.theme)))

/** Shows the look at once and keeps it for the next launch. */
export class KeepLook extends Command.Service<KeepLook>()("tutor/ios/KeepLook", { args: Look.fields }) {
  static readonly layer = this.toLayer(
    Effect.map(
      Preferences,
      (preferences) => (look: Look) =>
        Effect.andThen(showLook(look), writeSaved(Look, LOOK_KEY, look)).pipe(
          Effect.provideService(Preferences, preferences)
        )
    )
  )
}

/** Puts on the look this phone keeps, as the app opens, and says which it was. */
export class RestoreLook extends Command.Service<RestoreLook>()("tutor/ios/RestoreLook", { success: Look }) {
  static readonly layer = this.toLayer(
    Effect.map(
      Preferences,
      (preferences) => () => Effect.tap(savedLook, showLook).pipe(Effect.provideService(Preferences, preferences))
    )
  )
}

export const AppearanceLive = Layer.merge(KeepLook.layer, RestoreLook.layer)
