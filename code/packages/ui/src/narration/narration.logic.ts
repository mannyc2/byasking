/**
 * The tutor's words as they're said, and what plays them. The bar holds the clock; a page hears of each word and step
 * and gives them to what's on the stage. With no voice it's the same bar, and the words come at reading pace.
 */
import { type Shortcut, type WordState, wordState } from "@tutor/design-system/options"
import {
  captionAt,
  FRAME_MS,
  NarrationTrack,
  paces,
  PlaybackPace,
  StageClockState,
  stageMachine,
  StageTimeline
} from "@tutor/media"
import { Effect, Schema, Stream } from "effect"
import { Component, Subscription, UiSchema } from "effect/ui"
import { driveTo, hasVoice, NarrationDeck } from "./deck.logic.ts"

export const NarrationBarProps = Schema.Struct({
  timeline: StageTimeline,
  /** The voice. It can come later, while the text is already playing: the bar goes on from the same word. */
  track: Schema.optional(NarrationTrack),
  pace: Schema.optional(PlaybackPace),
  muted: Schema.optional(Schema.Boolean),
  reducedMotion: Schema.optional(Schema.Boolean),
  /** Starts by itself, as a new beat does. A browser that won't play a voice yet still lets the words out. */
  autoPlay: Schema.optional(Schema.Boolean),
  /** Leaves out the words, for a page that shows them somewhere else. */
  hideCaption: Schema.optional(Schema.Boolean),
  /** Somewhere to go, as when the learner steps the code by hand. `turn` is new each time, also for the same place. */
  goTo: Schema.optional(Schema.Struct({ ms: Schema.Finite, turn: Schema.Int }))
})
export type NarrationBarProps = typeof NarrationBarProps.Type

export const NarrationBarModel = Schema.Struct({
  clock: StageClockState,
  voiced: Schema.Boolean,
  /** Goes up when the clock is sent somewhere, so a place read before that is known to be old. */
  turn: Schema.Int
})
export type NarrationBarModel = typeof NarrationBarModel.Type

export const NarrationMessage = UiSchema.TaggedEnum({
  ToggledPlay: {},
  SteppedForward: {},
  SteppedBack: {},
  Scrubbed: { ms: Schema.Finite },
  PickedWord: { wordIndex: Schema.Int },
  PickedPace: { pace: PlaybackPace },
  ToggledMute: {},
  ChangedMotion: { reduced: Schema.Boolean },
  /** The track is ready, or there's none. */
  Loaded: { voiced: Schema.Boolean },
  Ticked: { ms: Schema.Finite, turn: Schema.Int }
})
export type NarrationMessage = typeof NarrationMessage.Type

export const NarrationEvents = UiSchema.TaggedEnum({
  /** Another word, another step, or it started or stopped. Not every tick: `positionMs` is where it was just then. */
  Moved: { clock: StageClockState }
})

/** Where it opens: at its start, or where it's sent, and playing if it starts by itself. */
export const startNarration = (props: NarrationBarProps): NarrationBarModel => {
  const { autoPlay, goTo, muted = false, pace = 1, reducedMotion = false, timeline } = props
  const machine = stageMachine(timeline, { voiced: hasVoice(props.track) })
  const start = machine.start({ muted, pace, reducedMotion })
  const there = goTo === undefined ? start : machine.seek(goTo.ms)(start)
  return { clock: autoPlay === true ? machine.play(there) : there, voiced: false, turn: 0 }
}

/** Whether a page has anything new to show. */
const looksSame = (a: StageClockState, b: StageClockState): boolean =>
  a.status === b.status &&
  a.currentWordIndex === b.currentWordIndex &&
  a.currentMorphStep === b.currentMorphStep &&
  a.currentDiagramStep === b.currentDiagramStep &&
  a.pace === b.pace &&
  a.muted === b.muted

export const NarrationBarLogic = Component.define({
  name: "NarrationBar",
  props: NarrationBarProps,
  model: NarrationBarModel,
  message: NarrationMessage,
  events: NarrationEvents
}).logic({
  init: ({ props }) => startNarration(props),
  update: ($, message) => {
    const { model, props } = $
    const { clock } = model
    const machineOf = (voiced: boolean) => stageMachine(props.timeline, { voiced })
    const machine = machineOf(model.voiced)
    /** Moves the clock and has the player follow. `isTold` is for a move that came from the player. */
    const to = (next: StageClockState, isTold = false, voiced = model.voiced) => {
      const isSent = !isTold && next.positionMs !== clock.positionMs
      const step = $.set({ clock: next, voiced, turn: isSent ? model.turn + 1 : model.turn })
      const driven =
        isTold && next.status === "playing" ? step : step.run(driveTo(next, isSent ? next.positionMs : null))
      return looksSame(clock, next) ? driven : driven.emit(NarrationEvents.Moved({ clock: next }))
    }
    return NarrationMessage.match(message, {
      ToggledPlay: () => to(clock.status === "playing" ? machine.pause(clock) : machine.play(clock)),
      SteppedForward: () => to(machine.stepForward(clock)),
      SteppedBack: () => to(machine.stepBackward(clock)),
      Scrubbed: ({ ms }) => to(machine.seek(ms)(clock)),
      PickedWord: ({ wordIndex }) => to(machine.seekToWord(wordIndex)(clock)),
      PickedPace: ({ pace }) => to(machine.setPace(pace)(clock)),
      ToggledMute: () => to(machine.setMuted(!clock.muted)(clock)),
      ChangedMotion: ({ reduced }) => to(machine.setReducedMotion(props.reducedMotion === true || reduced)(clock)),
      Loaded: ({ voiced }) => {
        const next = clock.durationMs === props.timeline.durationMs ? clock : machineOf(voiced).takeOver(clock)
        const step = $.set({ clock: next, voiced, turn: model.turn + 1 }).run(driveTo(next, next.positionMs))
        return looksSame(clock, next) ? step : step.emit(NarrationEvents.Moved({ clock: next }))
      },
      Ticked: ({ ms, turn }) => (turn === model.turn ? to(machine.tick(ms)(clock), true) : model)
    })
  },
  subscriptions: ({ model: { clock, turn }, props: { goTo, timeline, track } }) => [
    Subscription.make("track", [track?.cacheKey ?? "", timeline.durationMs], () =>
      Stream.fromEffect(NarrationDeck.use(({ load }) => load(track))).pipe(
        Stream.map((voiced) => NarrationMessage.Loaded({ voiced }))
      )
    ),
    goTo !== undefined &&
      Subscription.make("goTo", [goTo.turn], () => Stream.succeed(NarrationMessage.Scrubbed({ ms: goTo.ms }))),
    clock.status === "playing" &&
      Subscription.make("tick", [turn], () =>
        // It waits first, so the player has gone where it was sent before its place is read.
        Stream.fromEffectRepeat(
          Effect.andThen(
            Effect.sleep(FRAME_MS),
            NarrationDeck.use(({ positionMs }) => positionMs)
          )
        ).pipe(Stream.map((ms) => NarrationMessage.Ticked({ ms, turn })))
      )
  ]
})

export interface NarrationBarOptions<M> extends NarrationBarProps {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly onMove?: (clock: StageClockState) => M
}

/** "1:05". */
const minutes = (ms: number): string => {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}
export const placeWords = ({ durationMs, positionMs }: StageClockState): string =>
  `${minutes(positionMs)} of ${minutes(durationMs)}`

export const paceChoices = paces.map((pace) => ({ value: String(pace), label: `${pace}x` }))
export const paceOf = (value: string): PlaybackPace => paces.find((pace) => String(pace) === value) ?? 1

export const playLabel = ({ status }: StageClockState): string =>
  status === "playing" ? "Pause" : status === "ended" ? "Play again" : "Play"

/** The bar's keys, for the bar and for a page's list of shortcuts. Space and the arrows stay with what has focus. */
export const narrationShortcuts = (track?: NarrationTrack): ReadonlyArray<Shortcut<NarrationMessage>> => [
  { key: "k", label: "Play or pause", onPress: NarrationMessage.ToggledPlay() },
  { key: "j", label: "Back to the last step", onPress: NarrationMessage.SteppedBack() },
  { key: "l", label: "On to the next step", onPress: NarrationMessage.SteppedForward() },
  ...(hasVoice(track) ? [{ key: "m", label: "Voice on or off", onPress: NarrationMessage.ToggledMute() }] : [])
]

export interface NarratedCaptionOptions<M> {
  readonly timeline: StageTimeline
  readonly clock: StageClockState
  /** A word was pressed, to hear it from there. The bar's own controls do the same from the keyboard. */
  readonly onWord?: (wordIndex: number) => M
}

export interface NarratedWord {
  readonly text: string
  readonly wordIndex: number
  readonly state: WordState
}

/**
 * The caption being said, word by word. Before it starts, after it ends and with less motion the words are all there:
 * only a clock that's on its way holds any back.
 */
export const narratedWords = ({
  clock,
  timeline
}: Pick<NarratedCaptionOptions<never>, "clock" | "timeline">): ReadonlyArray<NarratedWord> => {
  const caption = captionAt(timeline, clock)
  const isWhole = clock.reducedMotion || clock.status === "idle" || clock.status === "ended"
  return timeline.words
    .filter(({ captionIndex }) => captionIndex === caption)
    .map(({ word, wordIndex }) => ({
      text: word,
      wordIndex,
      state: isWhole ? "said" : wordState(wordIndex, clock.currentWordIndex + 1)
    }))
}

export const narratedSentence = (words: ReadonlyArray<NarratedWord>): string => words.map(({ text }) => text).join(" ")
