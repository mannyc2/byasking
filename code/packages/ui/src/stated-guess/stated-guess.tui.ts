import * as OpenTui from "@effect/ui-opentui/OpenTui"
import * as OpenTuiSubscription from "@effect/ui-opentui/OpenTuiSubscription"
import {
  helper,
  Icon,
  Mark,
  Pressable,
  Row,
  Shortcuts,
  Stack,
  type TerminalPressableOptions,
  Text
} from "@tutor/design-system/tui"
import { asLabel } from "../words.logic.ts"
import {
  focusedReading,
  isCorrected,
  readingWords,
  StatedGuessLogic,
  StatedGuessMessage as Message,
  type StatedGuessOptions
} from "./stated-guess.logic.ts"

/** The keys that correct a guess: change it, take the change back, and ask why the tutor thinks so. */
export const GUESS_KEYS = { change: "c", undo: "u", why: "w" } as const

/** A screen with one guess binds its keys. With several, each is changed with the keyboard on it. */
const guess = (hotkeys: boolean) =>
  OpenTui.component(StatedGuessLogic).make({
    subscriptions: ({ model, props }) => [
      OpenTuiSubscription.shortcuts([
        ...(model.choosing ? [{ key: "escape", message: Message.PressedCancel() }] : []),
        ...(hotkeys && !model.choosing ? [{ key: GUESS_KEYS.change, message: Message.PressedChange() }] : []),
        ...(hotkeys && isCorrected(model, props) ? [{ key: GUESS_KEYS.undo, message: Message.PressedUndo() }] : [])
      ])
    ],
    view: (h, model) => {
      const { error, lead, readings, value } = h.props
      const corrected = isCorrected(model, h.props)
      const words = readingWords(h.props)
      const start = focusedReading(h.props)
      const button = (label: string, onPress: typeof Message.Type, key: string) => {
        const look: TerminalPressableOptions<typeof Message.Type> = { label, emphasis: "bare", onPress }
        return Pressable(h, hotkeys ? { ...look, shortcut: key } : look).key(label)
      }
      return Stack(h).children(
        Text(h, { tone: "quiet" }).children(
          `${lead} `,
          corrected ? Mark(h, { state: "own" }).children(words) : words,
          "."
        ),
        model.choosing
          ? Row(h, { gap: 2, wrap: true })
              .key("readings")
              .children(
                readings.map((reading) =>
                  Pressable(h, {
                    label: asLabel(reading.words),
                    pressed: reading.value === value,
                    onPress: Message.PickedReading({ value: reading.value })
                  })
                    .key(reading.value)
                    .focused(reading.value === start)
                ),
                Pressable(h, {
                  label: "Cancel",
                  emphasis: "bare",
                  shortcut: "Escape",
                  onPress: Message.PressedCancel()
                })
              )
          : Row(h, { gap: 2 })
              .key("actions")
              .children(
                button("Change", Message.PressedChange(), GUESS_KEYS.change),
                corrected && button("Undo", Message.PressedUndo(), GUESS_KEYS.undo)
              ),
        error !== undefined &&
          Row(h, { gap: 2, align: "start" }).children(Icon(h, { name: "notice" }), Text(h).children(error))
      )
    }
  })

export const StatedGuessComponent = guess(true)
const QuietGuess = guess(false)

export interface TerminalStatedGuessOptions<M> extends StatedGuessOptions<M> {
  /** `c` changes it and `u` takes that back, from anywhere on the screen. On by default, for a screen with one guess. */
  readonly hotkeys?: boolean
  /** Opens why the tutor thinks so. `w` sends it. */
  readonly onWhy?: M
}

export const StatedGuess = <M>(
  h: OpenTui.Tags<M>,
  { hotkeys = true, key, onChange, onWhy, ...props }: TerminalStatedGuessOptions<M>
) =>
  Stack(h)
    .key(key)
    .style({ flexShrink: 0 })
    .children(
      (hotkeys ? StatedGuessComponent : QuietGuess)(helper(h), {
        key: "guess",
        props,
        onEmit: { Changed: ({ value }) => onChange(value) }
      }),
      onWhy !== undefined && Shortcuts(h, "why", [{ key: GUESS_KEYS.why, label: "Why", onPress: onWhy }])
    )
