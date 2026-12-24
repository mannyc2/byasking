/**
 * The controls iOS draws itself, as HTML that looks like them: symbols, text
 * fields, switches and segmented controls. Only the simulator shows the real
 * ones; these are here so an exhibit's layout, words and presses are true.
 */
import { icons } from "@tutor/design-system/options"
import { Predicate } from "effect"
import type { Router, View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { colorFromNative, cssFromNative } from "./nativeStyle.ts"

export type NativeElement<M> = View.Element<M, Router.Router>

export const wordsOf = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined)

/** Props that say what a view is, or only matter to a real device. The rest is style. */
export const notStyle = new Set([
  "accessible",
  "accessibilityActions",
  "accessibilityElementsHidden",
  "accessibilityHint",
  "accessibilityLabel",
  "accessibilityRole",
  "accessibilityState",
  "accessibilityValue",
  "accessibilityViewIsModal",
  "allowFontScaling",
  "autoCapitalize",
  "autoCorrect",
  // The phone rounds these corners a little more smoothly, which CSS can't say yet.
  "borderCurve",
  "collapsable",
  "contentContainerStyle",
  "editable",
  "focusable",
  "hitSlop",
  "horizontal",
  "keyboardType",
  "maxLength",
  "multiline",
  "numberOfLines",
  "placeholder",
  "placeholderTextColor",
  "returnKeyType",
  "role",
  "secureTextEntry",
  "spellCheck",
  "submitBehavior",
  "textAlignVertical",
  "value"
])

/** An SF Symbol, which only Apple devices have, as the web's drawing of the same icon. */
const drawSymbol = <M>(h: Html.H<M>, node: NativeElement<M>, key: string) => {
  const { accessibilityLabel, name, size, tintColor } = node.props
  const icon = Object.values(icons).find(({ symbol }) => symbol === name)
  if (icon === undefined) throw new Error(`The iOS preview has no drawing for the symbol ${String(name)}.`)
  return h.svg
    .key(key)
    .class("p-icon")
    .attrs({ viewBox: "0 0 24 24", "aria-hidden": accessibilityLabel === undefined ? "true" : undefined })
    .attrs({ role: accessibilityLabel === undefined ? undefined : "img", "aria-label": wordsOf(accessibilityLabel) })
    .style({ width: `${Number(size)}px`, height: `${Number(size)}px`, color: colorFromNative("tintColor", tintColor) })
    .children(h.path.attr("d", icon.path))
}

/** The keyboard a field asks for, by the names the web has for them. */
const inputModes: Readonly<Record<string, string>> = {
  "ascii-capable": "text",
  "ascii-capable-number-pad": "numeric",
  "decimal-pad": "decimal",
  "email-address": "email",
  "number-pad": "numeric",
  numeric: "numeric",
  "phone-pad": "tel",
  url: "url",
  "web-search": "search"
}

const isAnswer = (handler: unknown): handler is (payload: object) => unknown => Predicate.isFunction(handler)

/** The message a view sends for what the learner did. */
export const sent = <M>(handler: unknown, payload: object): M | undefined =>
  // SAFETY: a native view's handler is a message or a function to one, and this view was built for `M`.
  (isAnswer(handler) ? handler(payload) : handler) as M | undefined

const drawInput = <M>(h: Html.H<M>, node: NativeElement<M>, key: string) => {
  const send = ({ value }: { readonly value: string }) => sent<M>(node.handlers["input"], { value })
  const value = wordsOf(node.props["value"]) ?? ""
  const { keyboardType, maxLength } = node.props
  const style = cssFromNative(node.props, notStyle)
  const attrs = {
    "aria-label": wordsOf(node.props["accessibilityLabel"]),
    "aria-description": wordsOf(node.props["accessibilityHint"]),
    placeholder: wordsOf(node.props["placeholder"]),
    disabled: node.props["editable"] === false ? "" : undefined,
    maxlength: typeof maxLength === "number" ? String(maxLength) : undefined,
    inputmode: typeof keyboardType === "string" ? inputModes[keyboardType] : undefined
  }
  const submit = () => sent<M>(node.handlers["submit"], { value })
  if (node.props["multiline"] === true) {
    // It starts a line high and grows, and Return makes a new line unless the field sends with it.
    const box = h.textarea
      .key(key)
      .class("g-native")
      .attrs({ ...attrs, rows: "1" })
      .value(value)
      .style(style)
    return node.props["submitBehavior"] === "submit"
      ? box
          .on("input", send)
          .on("keydown", (pressed) => (pressed.key === "Enter" && !pressed.shift ? submit() : undefined), {
            preventDefault: true
          })
      : box.on("input", send)
  }
  return (
    h.input
      .key(key)
      .class("g-native")
      .attrs({ ...attrs, type: node.props["secureTextEntry"] === true ? "password" : "text" })
      .value(value)
      .style(style)
      .on("input", send)
      // Return on the phone's keyboard. In a field of many lines it starts a new one, there as here.
      .on("keydown", (pressed) => (pressed.key === "Enter" ? submit() : undefined))
  )
}

/** What the system's own controls take besides a style. */
const notControlStyle = new Set([...notStyle, "disabled", "iosBackgroundColor", "segments", "thumbColor", "trackColor"])

const drawSwitch = <M>(h: Html.H<M>, node: NativeElement<M>, key: string) => {
  const { accessibilityHint, accessibilityLabel, disabled, thumbColor, trackColor, value } = node.props
  const on = value === true
  const track = Predicate.hasProperty(trackColor, on ? "true" : "false") ? trackColor[on ? "true" : "false"] : undefined
  const thumb = thumbColor === undefined ? undefined : colorFromNative("thumbColor", thumbColor)
  return h.button
    .key(key)
    .class("g-ios-switch")
    .attrs({ type: "button", role: "switch", "aria-checked": on ? "true" : "false" })
    .attrs({ "aria-label": wordsOf(accessibilityLabel), "aria-description": wordsOf(accessibilityHint) })
    .disabled(disabled === true)
    .style({
      ...cssFromNative(node.props, notControlStyle),
      ...(track === undefined ? {} : { background: colorFromNative("trackColor", track) })
    })
    .on("click", () => sent<M>(node.handlers["change"], { checked: !on }))
    .children(h.span.style(thumb === undefined ? {} : { background: thumb }))
}

const drawSegmented = <M>(h: Html.H<M>, node: NativeElement<M>, key: string) => {
  const { accessibilityLabel, disabled, segments, value } = node.props
  const labels = Array.isArray(segments) ? segments.map(String) : []
  return h.div
    .key(key)
    .class("g-ios-segments")
    .attrs({ role: "group", "aria-label": wordsOf(accessibilityLabel) })
    .style(cssFromNative(node.props, notControlStyle))
    .children(
      labels.map((label, index) =>
        h.button
          // Two segments may say the same thing.
          .key(`${index}:${label}`)
          .attrs({ type: "button", "aria-pressed": index === value ? "true" : "false" })
          .disabled(disabled === true)
          .on("click", () => sent<M>(node.handlers["change"], { index }))
          .children(label)
      )
    )
}

type Draw = <M>(h: Html.H<M>, node: NativeElement<M>, key: string) => View.Content<M, never>

/** What draws each control, by its native tag. */
export const controls: ReadonlyMap<string, Draw> = new Map<string, Draw>([
  ["input", drawInput],
  ["sfSymbol", drawSymbol],
  ["switch", drawSwitch],
  ["segmented", drawSegmented]
])
