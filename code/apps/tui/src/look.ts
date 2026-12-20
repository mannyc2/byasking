/** How the app looks in this terminal: the theme, the tutor's reading pace, and whether words come out one by one. */
import { Context, Effect, Layer, Schema, Stream, SubscriptionRef } from "effect"
import { Command, Query } from "effect/ui"
import { motion } from "@tutor/design-system/tokens"
import { KeptFiles, keptJson, NotKept } from "./config.ts"

export const Look = Schema.Struct({
  theme: Schema.Literals(["light", "dark", "system"]),
  wpm: Schema.Finite,
  motion: Schema.Literals(["device", "reduce", "full"])
})
export type Look = typeof Look.Type

/**
 * `system` is the terminal's own background. Decision 4 wants dark only when someone asks for it, and a terminal's
 * background is something its owner picked.
 */
export const DEFAULT_LOOK: Look = { theme: "system", wpm: motion.readingWpm, motion: "device" }

const LOOK_FILE = "look.json"
const lookFile = keptJson(LOOK_FILE, Look, DEFAULT_LOOK)

/** The look in use. Changing it shows at once and is kept for the next time. */
export class CurrentLook extends Context.Service<
  CurrentLook,
  {
    readonly get: Effect.Effect<Look>
    readonly changes: Stream.Stream<Look>
    readonly set: (look: Look) => Effect.Effect<void, NotKept>
  }
>()("@tutor/tui/look/CurrentLook") {
  static readonly layer = Layer.effect(
    CurrentLook,
    Effect.gen(function* () {
      const files = yield* KeptFiles
      const look = yield* SubscriptionRef.make(yield* lookFile.read)
      return {
        get: SubscriptionRef.get(look),
        changes: SubscriptionRef.changes(look),
        set: (next) =>
          Effect.andThen(SubscriptionRef.set(look, next), Effect.provideService(lookFile.write(next), KeptFiles, files))
      }
    })
  )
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
