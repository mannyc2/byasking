/**
 * Things you press or type in. Primary actions are ink, never a hue: colour
 * is kept for signals, so it never means "press me".
 */
import type { Html } from "effect/ui/html"
import { Button as KitButton, Field, Input } from "effect/ui/kit"

export type Emphasis = "primary" | "plain" | "bare" | "danger"

export interface PressableOptions<M> {
  readonly onPress?: M
  /**
   * One `primary` per view. `plain` is outlined; `bare` is for toolbars.
   * `danger` replaces `primary` only on the confirm button of an action that
   * can't be undone; anything with Undo stays `primary` or `plain`.
   */
  readonly emphasis?: Emphasis
  readonly size?: "regular" | "small"
  readonly disabled?: boolean
  /** A toggle that is on, or the option picked in a set. */
  readonly pressed?: boolean
  readonly type?: "button" | "submit"
}

/** A button, built on effect/ui's kit Button (keyboard, disabled, focus). */
export const Pressable = <M>(h: Html.H<M>, o: PressableOptions<M> = {}) =>
  KitButton(h, {
    ...(o.onPress !== undefined ? { onPress: o.onPress } : {}),
    props: { disabled: o.disabled ?? false, type: o.type ?? "button", focusableWhenDisabled: true }
  })
    .class("p-press")
    .attr("data-emphasis", o.emphasis ?? "plain")
    .attr("data-size", o.size === "small" ? "small" : undefined)
    .attr("data-pressed", o.pressed === true ? "" : undefined)
    .attr("aria-pressed", o.pressed === undefined ? undefined : o.pressed ? "true" : "false")

/**
 * A labelled text input. `key` must be stable and unique among siblings,
 * because the kit Field keeps focus and touched state per instance.
 */
export const TextField = <M>(
  h: Html.H<M>,
  o: {
    readonly key: string
    readonly label: string
    readonly value: string
    readonly placeholder?: string
    readonly hideLabel?: boolean
    readonly onUpdate: (value: string) => M
  }
) =>
  Field(h, {
    key: o.key,
    props: { invalid: false },
    view: (field) =>
      field.root(h.div.class("p-stack").attr("data-gap", "2")).children(
        field
          .label(h.label.class(o.hideLabel === true ? "p-sr" : "p-text").attr("data-role", "label"))
          .children(o.label),
        Input(h, {
          element: field.control(h.input.class("p-input").attr("placeholder", o.placeholder)),
          props: { value: o.value },
          onUpdate: ({ value }) => o.onUpdate(value)
        })
      )
  })
