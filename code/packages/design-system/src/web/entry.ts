/** Fields for one kind of value each. */
import { ByteSize, Redacted } from "effect"
import type { Html } from "effect/ui/html"
import { DateField as KitDateField, FileDrop as KitFileDrop, Input, OTPField, Slider as KitSlider } from "effect/ui/kit"
import {
  type CodeFieldOptions,
  type DateFieldOptions,
  type FileDropOptions,
  type SecretFieldOptions,
  type SelectFieldOptions,
  type SliderOptions,
  type TimeFieldOptions
} from "../options/entry.ts"
import { fractionOf, labelSide } from "../options/plot.ts"
import { Pressable } from "./action.ts"
import { FieldFrame, GroupFrame } from "./field.ts"
import { glyph } from "./icon.ts"
import { Row } from "./layout.ts"
import { Span } from "./text.ts"

/** A key or password, never shown back. */
export const SecretField = <M>(h: Html.H<M>, o: SecretFieldOptions<M>) => {
  const saved = o.saved
  return saved !== undefined
    ? GroupFrame(h, o, (field) =>
        field
          .group(Row(h, { gap: 3, justify: "between" }))
          .children(
            Span(h).children("Ends in ", h.code.class("p-code-inline").children(saved.ending)),
            field.member(
              Pressable(h, { label: "Replace", size: "small", disabled: o.disabled ?? false, onPress: saved.onReplace })
            )
          )
      )
    : FieldFrame(h, o, (field) =>
        Input(h, {
          element: field.control(
            h.input
              .class("p-input")
              .attrs({ type: "password", autocomplete: "off", spellcheck: "false", "data-mono": "" })
              .attr("placeholder", o.placeholder)
          ),
          props: { value: Redacted.value(o.value), disabled: field.disabled },
          onUpdate: ({ value }) => o.onUpdate(Redacted.make(value))
        })
      )
}

/** A short code, one box per character. Pasting fills them all. */
export const CodeField = <M>(h: Html.H<M>, o: CodeFieldOptions<M>) =>
  GroupFrame(h, o, (field) =>
    OTPField(h, {
      key: `${o.key}:code`,
      props: {
        value: Redacted.make(o.value),
        length: o.length,
        validationType: "alphanumeric",
        disabled: o.disabled ?? false
      },
      onEmit: {
        Updated: ({ value }) => o.onUpdate(Redacted.value(value).toUpperCase()),
        Completed: () => undefined,
        Rejected: () => undefined
      },
      view: (code) =>
        code.root(field.group(h.div.class("p-code-field"))).children(
          Array.from({ length: o.length }, (_, index) =>
            code.input({
              element: field.member(
                h.input.class("p-input").attr("data-error", o.error === undefined ? undefined : "")
              ),
              index
            })
          )
        )
    })
  )

/** One of many, in the browser's own menu, which a phone shows as its picker. */
export const SelectField = <M, V extends string>(h: Html.H<M>, o: SelectFieldOptions<M, V>) =>
  FieldFrame(h, o, (field) =>
    h.div.class("p-select").children(
      field
        .control(h.select.class("p-input"))
        .value(o.value)
        .on("change", ({ value }) => {
          const picked = o.choices.find((choice) => choice.value === value)
          return picked === undefined ? undefined : o.onPick(picked.value)
        })
        .children(o.choices.map(({ label, value }) => h.option.key(value).attr("value", value).children(label))),
      glyph(h, "down")
    )
  )

/** A date, typed. The placeholder shows the order the learner's region uses. */
export const DateField = <M>(h: Html.H<M>, o: DateFieldOptions<M>) =>
  FieldFrame(h, o, (field) =>
    KitDateField(h, {
      key: `${o.key}:date`,
      props: { value: o.value, disabled: field.disabled },
      onEmit: { Committed: ({ date }) => o.onCommit(date) },
      view: (date) => date.input(field.control(h.input.class("p-input"))).attr("placeholder", date.pattern)
    })
  )

/** A time of day, in the browser's own input. It follows the region's clock, and a phone shows it as its picker. */
export const TimeField = <M>(h: Html.H<M>, o: TimeFieldOptions<M>) =>
  FieldFrame(h, o, (field) =>
    field
      .control(h.input.class("p-input").attr("type", "time"))
      .value(o.value ?? "")
      .on("change", ({ value }) => o.onCommit(value === "" ? null : value))
  )

/** A value on a range. The words beside the label change as it moves. */
export const Slider = <M>(h: Html.H<M>, o: SliderOptions<M>) =>
  FieldFrame(h, o, (field) =>
    KitSlider(h, {
      key: `${o.key}:slider`,
      props: { value: o.value, min: o.min, max: o.max, step: o.step, disabled: field.disabled },
      onEmit: {
        Moved: ({ value }) => (typeof value === "number" ? o.onMove(value) : undefined),
        Committed: () => undefined
      },
      view: (slider) =>
        slider.root(h.div.class("p-slider")).children(
          Span(h, { role: "small", tone: "quiet", numeric: true }).children(o.words),
          slider.control(h.div.class("p-slider-control")).children(
            slider.track(h.div.class("p-slider-track")).children(
              slider.indicator(h.div.class("p-slider-filled")),
              slider.thumb({
                element: h.div.class("p-slider-thumb"),
                input: field.control(h.input).attr("aria-valuetext", o.words)
              })
            )
          ),
          o.marks !== undefined &&
            h.div
              .class("p-slider-marks")
              .attr("aria-hidden", "true")
              .children(
                o.marks.map((mark, i) => {
                  const at = fractionOf(mark.at, o.min, o.max)
                  // Near an edge it hangs inward, wherever the mark is in the list.
                  return h.span
                    .key(`${i}:${mark.label}`)
                    .attr("data-side", labelSide(at))
                    .style({ "--at": String(at) })
                    .children(mark.label)
                })
              )
        )
    })
  )

/** A place to drop a file, or press to choose one. */
export const FileDrop = <M>(h: Html.H<M>, o: FileDropOptions<M, File>) =>
  FieldFrame(h, o, (field) =>
    KitFileDrop(h, {
      key: `${o.key}:file`,
      props: {
        ...(o.accept === undefined ? {} : { accept: o.accept }),
        ...(o.maxMegabytes === undefined ? {} : { maxSize: ByteSize.megabytes(o.maxMegabytes) }),
        disabled: field.disabled
      },
      onEmit: {
        Picked: ({ files }) => (files[0] === undefined ? undefined : o.onPick(files[0])),
        Rejected: ({ reason }) => o.onReject(reason)
      },
      view: (drop) =>
        drop
          .root(h.div.class("p-file-drop").attr("data-error", o.error === undefined ? undefined : ""))
          .children(
            Span(h, { tone: "quiet" }).children(o.prompt),
            drop
              .trigger(
                field.control(h.button.class("p-press").attrs({ "data-emphasis": "plain", "data-size": "small" }))
              )
              .children("Choose a file")
          )
    })
  )
