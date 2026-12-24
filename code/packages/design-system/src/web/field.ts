/** Fields on the web: a label, the control, and words underneath for help or what went wrong. */
import type { Component, View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { Field, Input } from "effect/ui/kit"
import type { FieldOptions, TextFieldOptions } from "../options/action.ts"
import { glyph } from "./icon.ts"
import { stack } from "./layout.ts"

export type FieldParts = Component.Headless.Parts<typeof Field>

/** Kit Field props that say the same as the options. A field that can't be used shows no error. */
const fieldProps = (o: FieldOptions) => ({
  invalid: o.error !== undefined && o.disabled !== true,
  described: o.hint !== undefined && o.error === undefined,
  disabled: o.disabled ?? false
})

const frame = <M>(
  h: Html.H<M>,
  o: FieldOptions,
  name: "label" | "legend",
  control: (field: FieldParts) => View.Content<M, never>
) =>
  Field(h, {
    key: o.key,
    props: fieldProps(o),
    view: (field) => {
      const look = o.hideLabel === true ? "p-sr" : "p-text"
      return field
        .root(stack(h.div, { gap: 2 }))
        .children(
          (name === "label"
            ? field.label(h.label.class(look).attr("data-role", "label"))
            : field.legend(h.div.class(look).attr("data-role", "label"))
          ).children(o.label),
          control(field),
          o.hint !== undefined &&
            o.error === undefined &&
            field.description(h.div.class("p-field-words")).children(o.hint),
          field.error(h.div.class("p-field-words").attr("data-error", ""))?.children(glyph(h, "notice"), o.error)
        )
    }
  })

/**
 * A control inside the kit Field, which ties the label, the hint and the
 * error to it and keeps focus per `key`. `control` draws the control with
 * the Field's parts.
 */
export const FieldFrame = <M>(h: Html.H<M>, o: FieldOptions, control: (field: FieldParts) => View.Content<M, never>) =>
  frame(h, o, "label", control)

/**
 * The same frame for a group of controls. `control` draws the group with
 * `field.group` and each control in it with `field.member`, so the label
 * names the group and every member points at the hint or the error.
 */
export const GroupFrame = <M>(h: Html.H<M>, o: FieldOptions, control: (field: FieldParts) => View.Content<M, never>) =>
  frame(h, o, "legend", control)

/** One line that wraps and grows. A Return with nothing to send leaves the box as it was. */
const GrowingField = <M>(h: Html.H<M>, o: TextFieldOptions<M>, field: FieldParts) =>
  field
    .control(
      h.textarea
        .class("p-input")
        .attrs({
          rows: "1",
          placeholder: o.placeholder,
          "data-grows": "",
          enterkeyhint: "send"
        })
        .on(
          "keydown",
          // A Return while an input method is composing picks a word.
          ({ composing, key, shift }) =>
            key === "Enter" && !shift && !composing ? (o.onSubmit?.() ?? o.onUpdate(o.value)) : undefined,
          { preventDefault: true }
        )
    )
    .value(o.value)
    .on("input", ({ value }) => o.onUpdate(value))

/** A labelled text input. */
export const TextField = <M>(h: Html.H<M>, o: TextFieldOptions<M>) =>
  FieldFrame(h, o, (field) => {
    if (o.grows === true) return GrowingField(h, o, field)
    if (o.multiline === true) {
      return field
        .control(h.textarea.class("p-input").attr("placeholder", o.placeholder))
        .value(o.value)
        .on("input", ({ value }) => o.onUpdate(value))
    }
    const input = Input(h, {
      element: field.control(
        h.input
          .class("p-input")
          .attr("type", o.kind ?? "text")
          .attr("placeholder", o.placeholder)
      ),
      props: { value: o.value, disabled: field.disabled },
      onUpdate: ({ value }) => o.onUpdate(value)
    })
    // A form tells a Return that sends from one that picks a word in an input method.
    return o.onSubmit === undefined ? input : h.form.on("submit", o.onSubmit, { preventDefault: true }).children(input)
  })
