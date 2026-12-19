/**
 * What you press or type in, on every surface. Primary actions are ink,
 * never a hue: colour is kept for signals, so it never means "press me".
 */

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
}

export interface TextFieldOptions<M> {
  /** Stable and unique among siblings, so the field keeps its focus. */
  readonly key: string
  readonly label: string
  readonly value: string
  readonly placeholder?: string
  /** Leaves the label to screen readers. */
  readonly hideLabel?: boolean
  readonly onUpdate: (value: string) => M
}
