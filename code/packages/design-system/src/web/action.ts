/** Things you press or type in, with their behaviour from effect/ui's kit. */
import type { Html } from "effect/ui/html"
import { Button as KitButton, Field, Input } from "effect/ui/kit"
import type { PressableOptions, TextFieldOptions } from "../options/action.ts"

/** A button, built on the kit Button (keyboard, disabled, focus). `type` is the form's, which only the web has. */
export const Pressable = <M>(h: Html.H<M>, o: PressableOptions<M> & { readonly type?: "button" | "submit" }) =>
  KitButton(h, {
    ...(o.onPress !== undefined ? { onPress: o.onPress } : {}),
    props: { disabled: o.disabled ?? false, type: o.type ?? "button", focusableWhenDisabled: true }
  })
    .class("p-press")
    .attr("data-emphasis", o.emphasis ?? "plain")
    .attr("data-size", o.size === "small" ? "small" : undefined)
    .attr("data-pressed", o.pressed === true ? "" : undefined)
    .attr("aria-pressed", o.pressed === undefined ? undefined : o.pressed ? "true" : "false")
    .children(o.label)

/** A labelled text input. The kit Field keeps focus and touched state per `key`. */
export const TextField = <M>(h: Html.H<M>, o: TextFieldOptions<M>) =>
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
