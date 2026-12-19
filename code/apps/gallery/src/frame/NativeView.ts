/**
 * Draws native iOS views in a browser, so an exhibit shows the view the app
 * will use and not a copy of it. The views are data: this walks the tree
 * and writes each one as HTML. A phone may still lay out text differently,
 * and what only UIKit draws (sheets, menus, haptics) isn't here.
 */
import * as Native from "@effect/ui-native/Native"
import { Predicate } from "effect"
import { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { cssFromNative } from "./nativeStyle.ts"

type NativeElement<M> = View.Element<M, never>

/** Props that say what a view is, or only matter to a real device. The rest is style. */
const notStyle = new Set([
  "accessible",
  "accessibilityElementsHidden",
  "accessibilityHint",
  "accessibilityLabel",
  "accessibilityState",
  "accessibilityValue",
  "allowFontScaling",
  "collapsable",
  "contentContainerStyle",
  "focusable",
  "hitSlop",
  "horizontal",
  "numberOfLines",
  "placeholder",
  "placeholderTextColor",
  "role",
  "value"
])

/** The native roles our primitives use, as ARIA has them. A button is a real one. */
const roles = new Map<unknown, Html.AriaRole>([
  ["heading", "heading"],
  ["link", "link"],
  ["list", "list"],
  ["listitem", "listitem"],
  ["region", "region"]
])

const wordsOf = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined)

const flagOf = (state: unknown, name: string): boolean | undefined => {
  const flag = Predicate.hasProperty(state, name) ? state[name] : undefined
  return typeof flag === "boolean" ? flag : undefined
}

/** A press sends the view's message. Where the finger landed isn't known here. */
const pressOf = <M>(node: NativeElement<M>): View.Handler<M, unknown> | undefined => {
  const handler = node.handlers["press"]
  return Predicate.isFunction(handler) ? () => handler({ x: 0, y: 0 }) : handler
}

const pressedOpacity = (node: NativeElement<unknown>): string | undefined => {
  const options = node.eventOptions["pressIn"]
  const style = Predicate.hasProperty(options, "pressedStyle") ? options.pressedStyle : undefined
  return Predicate.hasProperty(style, "opacity") ? String(style.opacity) : undefined
}

const drawInput = <M>(h: Html.H<M>, node: NativeElement<M>, key: string) => {
  const typed = node.handlers["input"]
  return h.input
    .key(key)
    .class("g-native")
    .attr("aria-label", wordsOf(node.props["accessibilityLabel"]))
    .attr("placeholder", wordsOf(node.props["placeholder"]))
    .value(wordsOf(node.props["value"]) ?? "")
    .style(cssFromNative(node.props, notStyle))
    .on("input", ({ value }) => (Predicate.isFunction(typed) ? typed({ value }) : typed))
}

const draw = <M>(h: Html.H<M>, node: View.Node<M, never>, insideText: boolean, at: string): View.Content<M, never> => {
  if (node._tag === "Text") return node
  if (node._tag !== "Element") {
    throw new Error(`The iOS preview can't draw a ${node._tag}. Draw the component's view instead.`)
  }
  const key = node.elementKey ?? at
  if (node.tag === "input") return drawInput(h, node, key)
  const isText = node.tag === "text"
  const press = pressOf(node)
  const children = node.children.map((child, i) => draw(h, child, isText, `native-${i}`))
  const { role, accessibilityState, accessibilityValue, contentContainerStyle } = node.props
  const base = press !== undefined ? h.button.attr("type", "button").on("click", press) : insideText ? h.span : h.div
  const pressed = pressedOpacity(node)
  const selected = flagOf(accessibilityState, "selected")
  const view = base
    .key(key)
    .class("g-native", isText && "g-native-text", node.tag === "scroll" && "g-native-scroll")
    .class(node.props["numberOfLines"] === 1 && "g-native-line")
    .attr("role", press === undefined ? roles.get(role) : undefined)
    .attr(
      "aria-label",
      press === undefined && role === undefined ? undefined : wordsOf(node.props["accessibilityLabel"])
    )
    .attr(
      "aria-description",
      Predicate.hasProperty(accessibilityValue, "text") ? wordsOf(accessibilityValue.text) : undefined
    )
    .attr("aria-hidden", node.props["accessibilityElementsHidden"] === true ? "true" : undefined)
    .attr("aria-disabled", flagOf(accessibilityState, "disabled") === true ? "true" : undefined)
    .attr("aria-pressed", press === undefined || selected === undefined ? undefined : selected ? "true" : "false")
    .style({ ...cssFromNative(node.props, notStyle), ...(pressed === undefined ? {} : { "--pressed": pressed }) })
  if (node.tag !== "scroll") return view.children(children)
  const content = Predicate.isObject(contentContainerStyle) ? cssFromNative({ ...contentContainerStyle }) : {}
  return view.children(h.div.class("g-native").style(content).children(children))
}

/** The HTML for a view built with the native `h`. */
export const NativeView = <M>(h: Html.H<M>, render: (native: Native.Tags<M>) => View.Content<M, never>) => {
  // SAFETY: `tags` are the builders a component's native `h` holds. The library types them for no message in particular.
  const native = Native.tags as unknown as Native.Tags<M>
  return draw(h, View.toNode(render(native)), false, "native")
}
