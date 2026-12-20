/** What plays for one narration bar. Each bar has a deck of its own, so two on a page don't play over each other. */
import { AudioPlayer, isVoiced, type NarrationTrack, orSilent, PlaybackPace, type StageClockState } from "@tutor/media"
import { Context, Effect, Layer, Schema, Semaphore } from "effect"
import { Command, Component } from "effect/ui"

const DriveArgs = Schema.Struct({
  /** Null to go on from where it is. */
  seekMs: Schema.NullOr(Schema.Finite),
  playing: Schema.Boolean,
  pace: PlaybackPace,
  muted: Schema.Boolean
})
type DriveArgs = typeof DriveArgs.Type

const silence: NarrationTrack = { durationMs: 0, wordTimings: [], cacheKey: "" }

export class NarrationDeck extends Context.Service<
  NarrationDeck,
  {
    /** Gets a track ready, or silence. Says whether there's a voice to hear. */
    readonly load: (track: NarrationTrack | undefined) => Effect.Effect<boolean>
    /** Makes the player do as the clock does. Each one is done before the next begins. */
    readonly drive: (args: DriveArgs) => Effect.Effect<void>
    readonly positionMs: Effect.Effect<number>
  }
>()("@tutor/ui/narration/deck.logic/NarrationDeck") {
  static readonly layer = Layer.effect(
    NarrationDeck,
    Effect.gen(function* () {
      const player = yield* orSilent(yield* AudioPlayer)
      const one = yield* Semaphore.make(1)
      const alone = <A, E, R>(effect: Effect.Effect<A, E, R>) => one.withPermit(effect)
      yield* Effect.addFinalizer(() => player.pause)
      return NarrationDeck.of({
        load: (track) => alone(Effect.andThen(player.load(track ?? silence), player.isVoiced)),
        drive: Effect.fnUntraced(function* ({ muted, pace, playing, seekMs }: DriveArgs) {
          if (seekMs !== null) yield* player.seek(seekMs)
          yield* player.setPlaybackRate(pace)
          yield* player.setMuted(muted)
          yield* playing ? player.play : player.pause
        }, alone),
        positionMs: alone(player.currentTimeMs)
      })
    })
  )
}

export class DriveDeck extends Command.Service<DriveDeck>()("@tutor/ui/narration/deck.logic/DriveDeck", {
  args: DriveArgs.fields
}) {
  static readonly layer = this.toLayer(
    Effect.map(NarrationDeck, (deck) => (args) => Effect.as(deck.drive(args), Component.noop))
  )
}

/** Everything a narration bar needs but the player, which each host has its own of. */
export const deckLayer = DriveDeck.layer.pipe(Layer.provideMerge(NarrationDeck.layer))

export const driveTo = ({ muted, pace, status }: StageClockState, seekMs: number | null) =>
  DriveDeck.make({ seekMs, playing: status === "playing", pace, muted })

export const hasVoice = (track: NarrationTrack | undefined): boolean => track !== undefined && isVoiced(track)
