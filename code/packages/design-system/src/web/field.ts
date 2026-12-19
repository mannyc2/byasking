/** Fields on the web: a label, the control, and words underneath for help or what went wrong. */
import type { Component, View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { Field, Input } from "effect/ui/kit"
import type { FieldOptions, TextFieldOptions } from "../options/action.ts"
import { glyph } from "./icon.ts"
import { stack } from "./layout.ts"
import { Text } from "./text.ts"

export type FieldParts = Component.Headless.Parts<typeof Field>

/**
 * A control inside the kit Field, which ties the label, the hint and the
 * error to it and keeps focus per `key`. `control` draws the control with
 * the Field's parts.
 */
export const FieldFrame = <M>(h: Html.H<M>, o: FieldOptions, control: (field: FieldParts) => View.Content<M, never>) =>
  Field(h, {
    key: o.key,
    props: {
      invalid: o.error !== undefined,
      described: o.hint !== undefined && o.error === undefined,
      disabled: o.disabled ?? false
    },
    view: (field) =>
      field
        .root(stack(h.div, { gap: 2 }))
        .children(
          field
            .label(h.label.class(o.hideLabel === true ? "p-sr" : "p-text").attr("data-role", "label"))
            .children(o.label),
          control(field),
          o.hint !== undefined &&
            o.error === undefined &&
            field.description(h.div.class("p-field-words")).children(o.hint),
          field.error(h.div.class("p-field-words").attr("data-error", ""))?.children(glyph(h, "notice"), o.error)
        )
  })

/** The same frame for a group of controls, which carries the label as its own name. */
export const GroupFrame = <M>(h: Html.H<M>, o: FieldOptions, control: View.Content<M, never>) =>
  stack(h.div, { gap: 2 })
    .key(o.key)
    .children(
      o.hideLabel !== true && Text(h, { role: "label" }).attr("aria-hidden", "true").children(o.label),
      control,
      o.error !== undefined
        ? h.div.class("p-field-words").attrs({ "data-error": "", role: "alert" }).children(glyph(h, "notice"), o.error)
        : o.hint !== undefined && h.div.class("p-field-words").children(o.hint)
    )

/** A labelled text input. */
export const TextField = <M>(h: Html.H<M>, o: TextFieldOptions<M>) =>
  FieldFrame(h, o, (field) => {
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
