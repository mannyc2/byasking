/** Things you type in or pick from: a label, the control, and words underneath for help or what went wrong. */
import * as OpenTui from "@effect/ui-opentui/OpenTui"
import * as OpenTuiCommand from "@effect/ui-opentui/OpenTuiCommand"
import { Redacted } from "effect"
import { Command, Renderer } from "effect/ui"
import type { FieldOptions, TextFieldOptions } from "../options/action.ts"
import type { CheckboxOptions, Choice, ChoiceGroupOptions, SwitchOptions } from "../options/choice.ts"
import { type CodeFieldOptions, codeCharacters, type SecretFieldOptions } from "../options/entry.ts"
import { pressSpan, type SelectableOptions, selectedEdges } from "../options/selectable.ts"
import { focusEdges, Pressable, pressable } from "./action.ts"
import { attribute, color, ink } from "./theme.ts"

/** The label and the words underneath, around a control. */
export const FieldFrame = <M, R = never>(h: OpenTui.Tags<M>, o: FieldOptions, control: OpenTui.NoTextInput<M, R>) =>
  h.box
    .key(o.key)
    .style({ flexDirection: "column", flexShrink: 0 })
    .children(
      o.hideLabel !== true && h.text.style({ fg: color.text, attributes: attribute.bold }).children(o.label),
      control,
      o.error !== undefined
        ? h.text.style({ fg: color.text }).children(h.b("! "), o.error)
        : o.hint !== undefined && h.text.style({ fg: color.textQuiet }).children(o.hint)
    )

const inputLook = (o: FieldOptions) => ({
  textColor: o.disabled === true ? color.textWaiting : color.text,
  focusedTextColor: color.text,
  backgroundColor: color.surface,
  focusedBackgroundColor: color.surface,
  placeholderColor: color.textMuted,
  cursorColor: color.focus,
  focusable: o.disabled !== true
})

/** The line around a control you type in. It takes the focus colour while the control has the keyboard. */
const well = <M>(h: OpenTui.Tags<M>, o: FieldOptions) =>
  h.box.style({
    border: true,
    borderStyle: "rounded",
    borderColor: o.error === undefined ? color.lineStrong : color.text,
    backgroundColor: color.surface,
    paddingX: 1,
    flexShrink: 0
  })

/** How many rows a long answer starts with. It grows as it's typed. */
const ANSWER_ROWS = 3

const fieldRef = (key: string) => `field:${key}`

/** Puts the keyboard in the field with that key, in the component that asks. A key such as / goes there with it. */
export const focusField = (key: string) =>
  OpenTuiCommand.Focus.make({ ref: Renderer.ref(fieldRef(key)) }).pipe(Command.asNoop)

export const TextField = <M>(h: OpenTui.Tags<M>, o: TextFieldOptions<M>) => {
  const { multiline, onSubmit, onUpdate, placeholder = "", value } = o
  const field =
    multiline === true
      ? h.textarea
          .ref(OpenTui.ref(fieldRef(o.key), "textarea"))
          .value(value)
          .placeholder(placeholder)
          .on("input", (typed) => onUpdate(typed.value))
          .style({ ...inputLook(o), wrapMode: "word", minHeight: ANSWER_ROWS })
      : h.input
          .ref(OpenTui.ref(fieldRef(o.key), "input"))
          .value(value)
          .placeholder(placeholder)
          .on("input", (typed) => onUpdate(typed.value))
          .on("enter", () => onSubmit?.())
          .style(inputLook(o))
  return FieldFrame(h, o, well(h, o).children(field.attr("aria-label", o.label)))
}

/** A key or password. It shows how much was typed, and never what. */
export const SecretField = <M>(h: OpenTui.Tags<M>, o: SecretFieldOptions<M>) => {
  if (o.saved !== undefined) {
    return FieldFrame(
      h,
      o,
      h.box
        .style({ flexDirection: "row", columnGap: 2 })
        .children(
          h.text.style({ fg: color.text }).children("Ends in ", h.b(o.saved.ending)),
          Pressable(h, { label: "Replace", disabled: o.disabled ?? false, onPress: o.saved.onReplace })
        )
    )
  }
  const typed = Redacted.value(o.value)
  return FieldFrame(
    h,
    o,
    well(h, o).children(
      h.input
        .attr("aria-label", o.label)
        .value("•".repeat(typed.length))
        .placeholder(o.placeholder ?? "")
        .on("input", ({ value }) => o.onUpdate(Redacted.make(unmasked(typed, value))))
        .style(inputLook(o))
    )
  )
}

/**
 * What was typed, worked out from a field that shows dots. The characters
 * that aren't dots are new, and the dots on each side say which of the old
 * ones are still there.
 */
export const unmasked = (before: string, shown: string): string => {
  const kept = /^(•*)([\s\S]*?)(•*)$/.exec(shown)
  if (kept === null) return shown
  const [, start = "", added = "", end = ""] = kept
  const tail = end.length === 0 ? "" : before.slice(-end.length)
  // Nothing new: dots went from the end, since nothing says where else they went.
  return added === "" ? before.slice(0, start.length) : before.slice(0, start.length) + added + tail
}

/** A short code, with a place for each character still to come. */
export const CodeField = <M>(h: OpenTui.Tags<M>, o: CodeFieldOptions<M>) =>
  FieldFrame(
    h,
    o,
    well(h, o)
      .style({ alignSelf: "flex-start", width: o.length + 5 })
      .children(
        h.input
          .attr("aria-label", o.label)
          .value(o.value)
          .placeholder("_".repeat(o.length))
          .on("input", ({ value }) => o.onUpdate(codeCharacters(value, o.length)))
          .style({ ...inputLook(o), attributes: attribute.bold })
      )
  )

const optionRow = <M>(
  h: OpenTui.Tags<M>,
  o: { readonly label: string; readonly detail?: string; readonly mark: string; readonly on: boolean },
  onPress: M | undefined
) =>
  pressable(h, onPress, ink.empty)
    .attr("aria-label", o.label)
    .attr("aria-checked", String(o.on))
    .style({ ...focusEdges("transparent"), flexDirection: "row", columnGap: 1, flexShrink: 0, paddingRight: 1 })
    .children(
      h.text
        .style({
          fg: onPress === undefined ? color.textWaiting : color.text,
          flexShrink: 0,
          attributes: attribute.bold
        })
        .children(o.mark),
      h.box.style({ flexDirection: "column", flexShrink: 1 }).children(
        h.text
          .style({
            fg: onPress === undefined ? color.textWaiting : color.text,
            attributes: o.on ? attribute.bold : attribute.none
          })
          .children(o.label),
        o.detail !== undefined && h.text.style({ fg: color.textQuiet }).children(o.detail)
      )
    )

const choiceRow = <M, V extends string>(h: OpenTui.Tags<M>, o: ChoiceGroupOptions<M, V>, choice: Choice<V>) => {
  const on = choice.value === o.value
  const disabled = o.disabled === true || choice.disabled === true
  return optionRow(h, { ...choice, mark: on ? "◉" : "○", on }, disabled ? undefined : o.onPick(choice.value)).key(
    choice.value
  )
}

/** One of a few. The picked one has a filled dot and bold words, so it shows with no colour. */
export const ChoiceGroup = <M, V extends string>(h: OpenTui.Tags<M>, o: ChoiceGroupOptions<M, V>) =>
  FieldFrame(
    h,
    o,
    h.box
      .attr("aria-label", o.label)
      .style(
        o.layout === "segmented"
          ? { flexDirection: "row", flexWrap: "wrap", columnGap: 1 }
          : { flexDirection: "column" }
      )
      .children(o.choices.map((choice) => choiceRow(h, o, choice)))
  )

/** On or off at once. */
export const Switch = <M>(h: OpenTui.Tags<M>, o: SwitchOptions<M>) =>
  optionRow(
    h,
    { ...o, mark: o.checked ? "[on ]" : "[off]", on: o.checked },
    o.disabled === true ? undefined : o.onToggle(!o.checked)
  )

/** Agreeing to something that is saved with the rest of a form. */
export const Checkbox = <M>(h: OpenTui.Tags<M>, o: CheckboxOptions<M>) =>
  optionRow(
    h,
    { ...o, mark: o.checked ? "[✓]" : "[ ]", on: o.checked },
    o.disabled === true ? undefined : o.onToggle(!o.checked)
  ).key(o.key)

/**
 * A text the learner can pick from, a unit at a time or from one to another.
 * Each unit is a stop for the keyboard, and what's picked has a bar of ink
 * down its side.
 */
export const Selectable = <M, R = never>(
  h: OpenTui.Tags<M>,
  o: SelectableOptions<M>,
  draw: (ref: string) => OpenTui.NoTextInput<M, R>
) =>
  h.box
    .key(o.key)
    .attr("aria-label", o.label)
    .style({ flexDirection: "column" })
    .children(
      o.refs.map((ref) => {
        const edges = selectedEdges(o.selected, ref, o.refs)
        return pressable(h, o.disabled === true ? undefined : o.onSelect(pressSpan(o.selected, ref, o.refs)), ink.empty)
          .key(ref)
          .attr("aria-selected", String(edges !== undefined))
          .style({
            ...focusEdges("transparent"),
            flexDirection: "row",
            columnGap: 1,
            ...(edges === undefined ? {} : { borderColor: color.text, backgroundColor: ink.grid })
          })
          .children(h.box.style({ flexDirection: "column", flexGrow: 1, flexShrink: 1 }).children(draw(ref)))
      })
    )
