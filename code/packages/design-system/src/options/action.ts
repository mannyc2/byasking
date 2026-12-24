/** What you press or type in, on every surface. One ultramarine says "press me", and no signal uses it (decision 35). */
import type { IconName } from "./icon.ts"

/**
 * One `primary` per view. `soft` is a tint of the same colour, for the action
 * a row or a panel offers, so a list of them doesn't shout. `plain` is
 * outlined; `bare` is for toolbars. `danger` replaces `primary` only on the confirm button of an action that
 * can't be undone; anything with Undo stays `primary` or `plain`.
 */
export type Emphasis = "primary" | "soft" | "plain" | "bare" | "danger"

/** `large` is for the one button a screen is about; `small` is for rows and bars. */
export type PressSize = "small" | "regular" | "large"

export interface PressableOptions<M> {
  /** What it says, and its name for screen readers. */
  readonly label: string
  readonly onPress?: M
  readonly emphasis?: Emphasis
  readonly size?: PressSize
  readonly disabled?: boolean
  /** A toggle that is on, or the option picked in a set. */
  readonly pressed?: boolean
  readonly icon?: IconName
  /** Puts the icon after the words: a way on, or something that opens. */
  readonly iconAfter?: boolean
  /** Shows the icon alone. The label is still its name for screen readers. */
  readonly iconOnly?: boolean
}

/** The cross that closes what it's in. */
export const closeButton = <M>(onPress: M, size: PressSize = "regular"): PressableOptions<M> => ({
  label: "Close",
  icon: "close",
  iconOnly: true,
  size,
  emphasis: "bare",
  onPress
})

/** What every field has: a label, always, and room for words underneath. */
export interface FieldOptions {
  /** Stable, and unique in the component that draws it, so the field keeps its focus. */
  readonly key: string
  readonly label: string
  /** Leaves the label to screen readers. */
  readonly hideLabel?: boolean
  /** Help that stays in view. */
  readonly hint?: string
  /** What's wrong and how to fix it, in words. Replaces the hint. */
  readonly error?: string | undefined
  readonly disabled?: boolean
}

/** What is typed, which picks the keyboard on a phone. */
export type TextKind = "text" | "email" | "url" | "search"

export interface TextFieldOptions<M> extends FieldOptions {
  readonly value: string
  readonly placeholder?: string
  readonly kind?: TextKind
  /** Grows with what's typed, for answers longer than a line. */
  readonly multiline?: boolean
  /** Starts at one line and grows with what's typed. Return still sends; Shift and Return start a new line. */
  readonly grows?: boolean
  readonly onUpdate: (value: string) => M
  /**
   * Return was pressed. `undefined` sends nothing, so leave it set while there's
   * nothing to send. Not with `multiline`, where Return starts a new line.
   */
  readonly onSubmit?: () => M | undefined
}
