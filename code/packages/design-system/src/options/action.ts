/**
 * What you press or type in, on every surface. Primary actions are ink,
 * never a hue: colour is kept for signals, so it never means "press me".
 */
import type { IconName } from "./icon.ts"

/**
 * One `primary` per view. `plain` is outlined; `bare` is for toolbars.
 * `danger` replaces `primary` only on the confirm button of an action that
 * can't be undone; anything with Undo stays `primary` or `plain`.
 */
export type Emphasis = "primary" | "plain" | "bare" | "danger"

export interface PressableOptions<M> {
  /** What it says, and its name for screen readers. */
  readonly label: string
  readonly onPress?: M
  readonly emphasis?: Emphasis
  readonly size?: "regular" | "small"
  readonly disabled?: boolean
  /** A toggle that is on, or the option picked in a set. */
  readonly pressed?: boolean
  readonly icon?: IconName
  /** Shows the icon alone. The label is still its name for screen readers. */
  readonly iconOnly?: boolean
}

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
  readonly onUpdate: (value: string) => M
  /**
   * Return was pressed. `undefined` sends nothing, so leave it set while there's
   * nothing to send. Not with `multiline`, where Return starts a new line.
   */
  readonly onSubmit?: () => M | undefined
}
