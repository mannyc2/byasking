import { ChoiceGroup, Pressable, Row, shortcuts, Slider, stack, Word } from "@tutor/design-system/web"
import { WebAudioPlayer } from "@tutor/media/audioWeb"
import { Layer } from "effect"
import { Component } from "effect/ui"
import { Html, HtmlSubscription } from "effect/ui/html"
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
  narrationShortcuts,
  paceChoices,
  paceOf,
  placeWords,
  playLabel
} from "./narration.logic.ts"

/** The caption being said, with the word the voice is at. A screen reader gets the sentence whole, from the start. */
export const NarratedCaption = <M>(h: Html.H<M>, o: NarratedCaptionOptions<M>) => {
  const words = narratedWords(o)
  const { onWord } = o
  return h.p.class("c-caption u-narrated").children(
    h.span.attr("aria-hidden", "true").children(
      words.map(({ state, text, wordIndex }, i) => {
        const word = Word(h, state).children(text)
        return h.span
          .key(String(wordIndex))
          .children(
            onWord === undefined ? word : word.class("u-narrated-word").on("click", onWord(wordIndex)),
            i < words.length - 1 && " "
          )
      })
    ),
    h.span.class("p-sr").children(narratedSentence(words))
  )
}

/** What the bar draws, for a page that keeps the clock itself. */
export const NarrationControls = (
  h: Html.H<Message>,
  { hideCaption, timeline, track }: NarrationBarProps,
  { clock }: NarrationBarModel
) => {
  const playing = clock.status === "playing"
  const control = (label: string, icon: "back" | "forward", onPress: Message) =>
    Pressable(h, { label, icon, iconOnly: true, emphasis: "bare", onPress })
  return stack(h.div.class("u-narration-bar"), { gap: 4 })
    .attrs({ role: "group", "aria-label": "Narration" })
    .children(
      hideCaption !== true &&
        NarratedCaption(h, { timeline, clock, onWord: (wordIndex) => Message.PickedWord({ wordIndex }) }),
      h.div.class("u-narration-controls").children(
        Row(h, { gap: 1 }).children(
          control("Back a step", "back", Message.SteppedBack()),
          Pressable(h, {
            label: playLabel(clock),
            icon: playing ? "pause" : clock.status === "ended" ? "replay" : "play",
            iconOnly: true,
            onPress: Message.ToggledPlay()
          }),
          control("On a step", "forward", Message.SteppedForward())
        ),
        h.div.class("u-narration-scrub").children(
          Slider(h, {
            key: "place",
            label: "Place in the narration",
            hideLabel: true,
            value: clock.positionMs,
            min: 0,
            max: Math.max(clock.durationMs, 1),
            step: 100,
            words: placeWords(clock),
            onMove: (ms) => Message.Scrubbed({ ms })
          })
        ),
        ChoiceGroup(h, {
          key: "pace",
          label: "Pace",
          hideLabel: true,
          layout: "segmented",
          value: String(clock.pace),
          choices: paceChoices,
          onPick: (value) => Message.PickedPace({ pace: paceOf(value) })
        }),
        hasVoice(track) &&
          Pressable(h, { label: "Voice", size: "small", pressed: !clock.muted, onPress: Message.ToggledMute() })
      )
    )
}

/** The bar with no player yet, for a page that has one of its own. */
export const NarrationBarNoDeps = Html.component(NarrationBarLogic).make({
  subscriptions: ({ props: { track } }) => [
    shortcuts(narrationShortcuts(track)),
    HtmlSubscription.onMediaQuery("(prefers-reduced-motion: reduce)", (reduced) => Message.ChangedMotion({ reduced }))
  ],
  view: (h, model) => NarrationControls(h, h.props, model)
})

/** The bar with the browser's own player. Each has one of its own. */
export const NarrationBarComponent = Component.provide(
  NarrationBarNoDeps,
  deckLayer.pipe(Layer.provide(WebAudioPlayer.layer())),
  { local: true }
)

export const NarrationBar = <M>(h: Html.H<M>, { key, onMove, ...props }: NarrationBarOptions<M>) =>
  NarrationBarComponent(h, { key, props, onEmit: { Moved: ({ clock }) => onMove?.(clock) } })
