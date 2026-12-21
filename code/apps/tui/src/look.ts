/** How the app looks in this terminal: the theme, the tutor's reading pace, and whether words come out one by one. */
import { Context, Effect, Layer, Ref, Schema, Stream, SubscriptionRef } from "effect"
import { Command, Query } from "effect/ui"
import { motion } from "@tutor/design-system/tokens"
import { KeptFiles, keptJson, NotKept } from "./config.ts"

export const Look = Schema.Struct({
  theme: Schema.Literals(["light", "dark", "system"]),
  wpm: Schema.Finite,
  motion: Schema.Literals(["device", "reduce", "full"])
})
export type Look = typeof Look.Type

export type Theme = Look["theme"]
export const THEMES: ReadonlyArray<Theme> = Look.fields.theme.literals

/** Light, as decision 4 wants: dark only when someone asks for it, in Settings or with `--theme`. */
export const DEFAULT_LOOK: Look = { theme: "light", wpm: motion.readingWpm, motion: "device" }

/** What a theme comes to here. `system` follows the terminal's own background. */
export const themeOf = (theme: Theme, background: "light" | "dark"): "light" | "dark" =>
  theme === "system" ? background : theme

const LOOK_FILE = "look.json"
const lookFile = keptJson(LOOK_FILE, Look, DEFAULT_LOOK)

const lookIn = (theme: Theme | undefined) =>
  Effect.gen(function* () {
    const files = yield* KeptFiles
    const saved = yield* Ref.make(yield* lookFile.read)
    const look = yield* SubscriptionRef.make(
      theme === undefined ? yield* Ref.get(saved) : { ...(yield* Ref.get(saved)), theme }
    )
    return {
      get: SubscriptionRef.get(look),
      changes: SubscriptionRef.changes(look),
      set: (next: Look) =>
        Effect.gen(function* () {
          const shown = yield* SubscriptionRef.get(look)
          // A theme from `--theme` is for this run only, so the saved one stays until the learner picks another.
          const kept =
            theme !== undefined && next.theme === shown.theme ? { ...next, theme: (yield* Ref.get(saved)).theme } : next
          yield* SubscriptionRef.set(look, next)
          yield* Effect.provideService(lookFile.write(kept), KeptFiles, files)
          yield* Ref.set(saved, kept)
        })
    }
  })

/** The look in use. Changing it shows at once and is kept for the next time. */
export class CurrentLook extends Context.Service<
  CurrentLook,
  {
    readonly get: Effect.Effect<Look>
    readonly changes: Stream.Stream<Look>
    readonly set: (look: Look) => Effect.Effect<void, NotKept>
  }
>()("@tutor/tui/look/CurrentLook") {
  static readonly layer = Layer.effect(CurrentLook, lookIn(undefined))

  /** The kept look, with `theme` over it until the learner picks one in Settings. */
  static readonly layerWith = (theme: Theme | undefined) => Layer.effect(CurrentLook, lookIn(theme))
}

/** Reads the look, and hears of each change to it. */
export class GetLook extends Query.StreamService<GetLook>()("tutor/tui/GetLook", { success: Look }) {
  static readonly layer = this.toLayer(
    Effect.map(
      CurrentLook,
      ({ changes }) =>
        () =>
          changes
    )
  )
}

export class KeepLook extends Command.Service<KeepLook>()("tutor/tui/KeepLook", {
  args: Look.fields,
  error: NotKept,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(Effect.map(CurrentLook, ({ set }) => set))
}
