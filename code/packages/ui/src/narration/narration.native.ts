import * as Native from "@effect/ui-native/Native"
import { onChange } from "@effect/ui-native/kit/AccessibilityInfo"
import { ChoiceGroup, Meter, Pressable, Row, Span, Stack, Text, Word } from "@tutor/design-system/native"
import { kitHelper } from "@tutor/design-system/native/theme"
import { SilentAudioPlayer } from "@tutor/media"
import { Layer } from "effect"
import { Component } from "effect/ui"
import { deckLayer, hasVoice } from "./deck.logic.ts"
import {
  type NarratedCaptionOptions,
  narratedSentence,
  narratedWords,
  NarrationBarLogic,
  type NarrationBarModel,
  type NarrationBarOptions,
  type NarrationBarProps,
  NarrationMessage as Message,
  paceChoices,
  paceOf,
  placeWords,
  playLabel
} from "./narration.logic.ts"

/** The caption being said, with the word the voice is at. VoiceOver reads a paragraph as one, so it gets it whole. */
export const NarratedCaption = <M>(h: Native.Tags<M>, o: NarratedCaptionOptions<M>) => {
  const words = narratedWords(o)
  const { onWord } = o
  return Text(h, { role: "reading" })
    .prop("accessibilityLabel", narratedSentence(words))
    .style({ textAlign: "center" })
    .children(
      words.map(({ state, text, wordIndex }, i) => {
        const word = Word(h, state)
          .key(String(wordIndex))
          .style(state === "current" ? { fontWeight: "600" } : {})
          .children(i < words.length - 1 ? `${text} ` : text)
        return onWord === undefined ? word : word.on("press", onWord(wordIndex))
      })
    )
}

/** What the bar draws, for a screen that keeps the clock itself. */
export const NarrationControls = (
  h: Native.Tags<Message>,
  { hideCaption, timeline, track }: NarrationBarProps,
  { clock }: NarrationBarModel
) => {
  const playing = clock.status === "playing"
  const control = (label: string, icon: "back" | "forward", onPress: Message) =>
    Pressable(h, { label, icon, iconOnly: true, emphasis: "bare", onPress })
  return Stack(h, { gap: 4 }).children(
    hideCaption !== true &&
      NarratedCaption(h, { timeline, clock, onWord: (wordIndex) => Message.PickedWord({ wordIndex }) }),
    Meter(h, {
      label: "Place in the narration",
      value: clock.positionMs,
      max: clock.durationMs,
      words: placeWords(clock),
      size: "full",
      hideWords: true
    }),
    Row(h, { gap: 3, justify: "between" }).children(
      Span(h, { role: "small", tone: "quiet", numeric: true }).children(placeWords(clock)),
      Row(h, { gap: 2 }).children(
        control("Back a step", "back", Message.SteppedBack()),
        Pressable(h, {
          label: playLabel(clock),
          icon: playing ? "pause" : clock.status === "ended" ? "replay" : "play",
          iconOnly: true,
          onPress: Message.ToggledPlay()
        }),
        control("On a step", "forward", Message.SteppedForward())
      ),
      hasVoice(track) &&
        Pressable(h, { label: "Voice", size: "small", pressed: !clock.muted, onPress: Message.ToggledMute() })
    ),
    ChoiceGroup(h, {
      key: "pace",
      label: "Pace",
      hideLabel: true,
      layout: "segmented",
      value: String(clock.pace),
      choices: paceChoices,
      onPick: (value) => Message.PickedPace({ pace: paceOf(value) })
    })
  )
}

/** The bar with no player yet. An app that can play sound gives it one behind `AudioPlayer`. */
export const NarrationBarNoDeps = Native.component(NarrationBarLogic).make({
  subscriptions: () => [onChange("reduceMotion", (reduced) => Message.ChangedMotion({ reduced }))],
  view: (h, model) => NarrationControls(h, h.props, model)
})

/**
 * The bar with nothing to play sound: React Native has no player of its own, and the app has none yet. Its words come
 * at the voice's own times, in silence.
 */
export const NarrationBarComponent = Component.provide(
  NarrationBarNoDeps,
  deckLayer.pipe(Layer.provide(SilentAudioPlayer.layer)),
  { local: true }
)

export const NarrationBar = <M>(h: Native.Tags<M>, { key, onMove, ...props }: NarrationBarOptions<M>) =>
  NarrationBarComponent(kitHelper(h), { key, props, onEmit: { Moved: ({ clock }) => onMove?.(clock) } })
