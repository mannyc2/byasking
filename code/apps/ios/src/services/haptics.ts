/**
 * A touch the learner feels: a tick for a choice, a buzz for something that
 * failed. A port, so the app can use the system's feedback generators once a
 * module brings them, and tests can hear what was played.
 */
import { Vibration } from "@effect/ui-native/kit"
import { Context, Effect, Layer, Ref, Schema } from "effect"
import { Command } from "effect/ui"

/** What happened: a pick, a step done, something to look at, or a failure. */
export const HapticKind = Schema.Literals(["select", "success", "warning", "error"])
export type HapticKind = typeof HapticKind.Type

export class Haptics extends Context.Service<Haptics, { readonly play: (kind: HapticKind) => Effect.Effect<void> }>()(
  "@tutor/ios/services/haptics"
) {
  /**
   * React Native's vibration: iOS has one length of it, too much for a tick,
   * so only warnings and failures are felt until a feedback-generator module
   * is linked.
   */
  static readonly layerVibration = Layer.succeed(Haptics, {
    play: (kind) => (kind === "warning" || kind === "error" ? Vibration.vibrate() : Effect.void)
  })
}

/** What a test's device felt, in order. */
export class HapticLog extends Context.Service<HapticLog, Ref.Ref<ReadonlyArray<HapticKind>>>()(
  "@tutor/ios/services/haptics/HapticLog"
) {
  /** Haptics that write down each one played, with the log to read them back. */
  static readonly layer = Layer.unwrap(
    Effect.map(Ref.make<ReadonlyArray<HapticKind>>([]), (log) =>
      Layer.merge(
        Layer.succeed(HapticLog, log),
        Layer.succeed(Haptics, { play: (kind) => Ref.update(log, (played) => [...played, kind]) })
      )
    )
  )
}

/** Plays a haptic from an update: `$.run(PlayHaptic.make({ kind }).pipe(Command.asNoop))`. */
export class PlayHaptic extends Command.Service<PlayHaptic>()("tutor/ios/PlayHaptic", { args: { kind: HapticKind } }) {
  static readonly layer = this.toLayer(
    Effect.map(
      Haptics,
      (haptics) =>
        ({ kind }: { readonly kind: HapticKind }) =>
          haptics.play(kind)
    )
  )
}

/** What an update runs so the learner feels it. */
export const felt = (kind: HapticKind) => PlayHaptic.make({ kind }).pipe(Command.asNoop)
