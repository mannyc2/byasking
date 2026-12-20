/** Picking a stretch of a text on the web: a listbox whose options are its reference units. */
import { Schema } from "effect"
import { Component, UiSchema, type View } from "effect/ui"
import { Html, HtmlCommand } from "effect/ui/html"
import {
  orderSpan,
  pressSpan,
  extendSpan,
  type SelectableOptions,
  selectByKey,
  selectedEdges,
  SelectedSpan,
  selectedWords,
  selectStop
} from "../options/selectable.ts"
import { Announce } from "./scroll.ts"

const Unit = Html.ref("SelectableUnit", "div")

const Message = UiSchema.TaggedEnum({
  Pressed: { ref: Schema.String, shift: Schema.Boolean },
  PressedKey: { ref: Schema.String, key: Schema.String, shift: Schema.Boolean }
})

/** Keeps only where the keyboard is. What's picked is the page's. */
const SelectableBox = Html.component({
  name: "Selectable",
  props: Schema.Struct({
    refs: Schema.Array(Schema.String),
    selected: Schema.NullOr(SelectedSpan),
    disabled: Schema.Boolean
  }),
  model: Schema.Struct({ at: Schema.NullOr(Schema.String) }),
  message: Message,
  events: UiSchema.TaggedEnum({ Selected: { span: Schema.NullOr(SelectedSpan) } }),
  restore: false
}).make({
  init: () => ({ at: null }),
  update: {
    Pressed: ($, { ref, shift }) => {
      const { refs, selected } = $.props
      // Shift and a press run from where the keyboard was, as they do in any list.
      const from = selectStop($.model.at, selected, refs) ?? ref
      const span = shift ? extendSpan(selected, from, ref, refs) : pressSpan(selected, ref, refs)
      return $.set({ at: ref }).emit({ _tag: "Selected", span })
    },
    PressedKey: ($, { key, ref, shift }) => {
      const { refs, selected } = $.props
      const next = selectByKey({ key, shift }, ref, selected, refs)
      if (next === undefined) return $.model
      const moved = $.set({ at: next.at })
      const told = next.span === selected ? moved : moved.emit({ _tag: "Selected", span: next.span })
      return next.at === ref ? told : told.run(HtmlCommand.focus(Unit.at(next.at), () => Component.noop))
    }
  },
  parts: (p, { at }) => {
    const { disabled, refs, selected } = p.props
    const stop = selectStop(at, selected, refs)
    return {
      unit: p.part("div", (b, ref: string) => {
        const edges = selectedEdges(selected, ref, refs)
        const unit = b.attrs({
          role: "option",
          "aria-selected": edges === undefined ? "false" : "true",
          "data-first": edges?.first === true ? "" : undefined,
          "data-last": edges?.last === true ? "" : undefined
        })
        return disabled
          ? unit
          : unit
              .attr("tabindex", ref === stop ? "0" : "-1")
              .ref(Unit.at(ref))
              .on("click", ({ shift }) => Message.Pressed({ ref, shift }))
              .on(
                "keydown",
                ({ alt, composing, ctrl, key, meta, shift }) =>
                  !alt && !composing && !ctrl && !meta && selectByKey({ key, shift }, ref, selected, refs) !== undefined
                    ? Message.PressedKey({ ref, key, shift })
                    : undefined,
                { preventDefault: true }
              )
      })
    }
  }
})

/**
 * A text the learner can pick from, a unit at a time or from one to another.
 * `draw` gives what's in a unit. It's read out as one thing, so it can't
 * hold anything that's pressed itself.
 */
export const Selectable = <M>(h: Html.H<M>, o: SelectableOptions<M>, draw: (ref: string) => View.Content<M, never>) =>
  SelectableBox(h, {
    key: o.key,
    props: { refs: o.refs, selected: orderSpan(o.selected, o.refs), disabled: o.disabled ?? false },
    onEmit: { Selected: ({ span }) => o.onSelect(span) },
    view: (box) =>
      h.div
        .class("p-selectable")
        .attr("data-disabled", o.disabled === true ? "" : undefined)
        .children(
          h.div
            .attrs({
              role: "listbox",
              "aria-label": o.label,
              "aria-multiselectable": "true",
              "aria-disabled": o.disabled === true ? "true" : undefined
            })
            .children(
              o.refs.map((ref) => box.unit(h.div.key(ref).class("p-selectable-unit"), ref).children(draw(ref)))
            ),
          Announce(h, { text: selectedWords(o.selected, o.refs) })
        )
  })
