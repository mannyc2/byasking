/**
 * Draws native iOS views in a browser, so an exhibit shows the view the app
 * will use and not a copy of it. The views are data: this walks the tree
 * and writes each one as HTML. A phone may still lay out text differently,
 * and a sheet here is only the shape of the system's.
 */
import { Announce } from "@tutor/design-system/web"
import * as Native from "@effect/ui-native/Native"
import { identity, Predicate } from "effect"
import { Component, type Router, View } from "effect/ui"
import { Html } from "effect/ui/html"
import { MeasuredFrame } from "./MeasuredFrame.ts"
import { HeadlessPreview, isHeaded, isPressedByPart, withPartPresses } from "./nativeHeadless.ts"
import { controls, type NativeElement, notStyle, sent, wordsOf } from "./nativeControls.ts"
import { cssFromNative } from "./nativeStyle.ts"

/** What an exhibit's iOS view may be. A link asks for the app's router, which only a real device uses. */
export type NativeContent<M> = View.Content<M, Router.Router>

/** The views that hold others. `controls` has the rest, and a tag in neither throws, so nothing is quietly missing. */
const KNOWN_CONTAINER_TAGS = new Set(["view", "text", "scroll", "safeArea", "modal"])

/** The native roles our primitives use, as ARIA has them. A view that can be pressed is a real button, until it rests. */
const roles = new Map<unknown, Html.AriaRole>([
  ["alert", "alert"],
  ["button", "button"],
  ["checkbox", "checkbox"],
  ["group", "group"],
  ["heading", "heading"],
  ["img", "img"],
  ["link", "link"],
  ["list", "list"],
  ["listitem", "listitem"],
  ["menu", "menu"],
  ["menuitem", "menuitem"],
  ["meter", "meter"],
  ["note", "note"],
  ["progressbar", "progressbar"],
  ["radio", "radio"],
  ["radiogroup", "radiogroup"],
  ["region", "region"],
  ["status", "status"],
  ["switch", "switch"],
  ["tab", "tab"],
  ["tablist", "tablist"]
])

/** A button that is more than a button. */
const pressedRoles = new Map<unknown, Html.AriaRole>([
  ["checkbox", "checkbox"],
  ["link", "link"],
  ["menuitem", "menuitem"],
  ["radio", "radio"],
  ["switch", "switch"],
  ["tab", "tab"]
])

/** Roles whose value is a number, which they say in words. */
const valued = new Set<unknown>(["meter", "progressbar"])

/** How a role says it's the picked one: the page a link is on, the open tab, or a button that stays in. */
const selectedAttrs = (role: unknown, pressable: boolean, selected: boolean | undefined) => {
  if (selected === undefined) return {}
  if (role === "link") return { "aria-current": selected ? "page" : undefined } as const
  const said = selected ? "true" : "false"
  if (role === "tab") return { "aria-selected": said } as const
  return pressable ? ({ "aria-pressed": said } as const) : {}
}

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

/** A component of ours with state. It needs nothing from the phone, so it runs here too. */
type Stateful = Component.Component<string, unknown, unknown, unknown, unknown>

/** Its own logic, with its native view drawn like any other. */
const previewOf = (component: Stateful) =>
  Html.component({
    name: component.definition.name,
    props: component.props,
    model: component.model,
    message: component.message,
    events: component.events
  }).make({
    init: ($) => {
      const first = component.init($.props)
      return $.set(first.model)
        .run(...first.commands)
        .emit(...first.events)
    },
    update: ($, message) => {
      const next = component.update($.model, message, $.props)
      return $.set(next.model)
        .run(...next.commands)
        .emit(...next.events)
    },
    subscriptions: ({ model, props }) => component.subscriptions?.(model, props) ?? [],
    view: (h, model) => draw(h, component.view(model, h.props), false, "native")
  })

const isStateful = (u: unknown): u is Stateful => Component.isComponent(u)

/** One preview per component, so a redraw finds the one that's already up and its state. */
const previews = new WeakMap<Stateful, ReturnType<typeof previewOf>>()

/** The components our views have inside them. Some only the phone can run, and those draw nothing or a stand-in. */
const drawComponent = <M>(h: Html.H<M>, child: View.Child<M, Router.Router>, at: string): View.Content<M, never> => {
  const { component, key, onEmit, props, view } = child
  const definition = Predicate.hasProperty(component, "definition") ? component.definition : undefined
  const name = Predicate.hasProperty(definition, "name") ? definition.name : undefined
  if (name === "Announcer" && Predicate.hasProperty(props, "text")) {
    const urgent = Predicate.hasProperty(props, "urgent") && props.urgent === true
    return Announce(h, { text: wordsOf(props.text) ?? "", urgent })
  }
  if (name === "Measured" && view !== undefined) {
    return MeasuredFrame(h, {
      key: at,
      view: ({ frame, width }) =>
        frame(h.div).children(draw(h, View.toNode(view({ width, frame: identity })), false, `${at}-measured`))
    })
  }
  // Nothing here counts down, so a toast stays up to be looked at.
  if (name === "Countdown") return View.text("")
  if (isHeaded(component)) {
    // lint-allow separator: a key for the drawing's parts, and never shown
    return HeadlessPreview(h, component, child, (node) => draw(h, node, false, `${at}-${name}`))
  }
  if (!isStateful(component)) throw new Error(`The iOS preview can't run ${String(name)}.`)
  const preview = previews.get(component) ?? previewOf(component)
  previews.set(component, preview)
  return preview(h, { key, props, onEmit })
}

/**
 * A window of the system's over the screen: a sheet, or one the view paints itself. Escape asks it to close, as a swipe
 * down does on a phone. It can hold the focus, so that Escape works after a press on its own background.
 */
const modalWindow = <M>(h: Html.H<M>, node: NativeElement<M>, key: string) =>
  h.div
    .key(key)
    .class("g-ios-modal")
    .attrs({ role: "dialog", "aria-modal": "true", "data-sheet": node.props["transparent"] === true ? undefined : "" })
    .attr("tabindex", "-1")
    .on("keydown", (pressed) => (pressed.key === "Escape" ? sent<M>(node.handlers["requestClose"], {}) : undefined))

interface DrawnParts<M> {
  readonly key: string
  readonly children: ReadonlyArray<View.Content<M, never>>
  readonly isText: boolean
  readonly insideText: boolean
  readonly press: ReturnType<typeof pressOf<M>>
}

/** `true` and `false` as ARIA spells them, and nothing for a state the view doesn't have. */
const ariaFlag = (flag: boolean | undefined) => (flag === undefined ? undefined : flag ? "true" : "false")
/** Attributes that are either on or left out. */
const ariaOn = (on: boolean) => (on ? "true" : undefined)

/** What scrolls in a scroll view, in a box of its own as on a phone. */
const scrolled = <M>(h: Html.H<M>, { props }: NativeElement<M>, children: DrawnParts<M>["children"]) => {
  const { contentContainerStyle, horizontal } = props
  const content = {
    // What scrolls sideways is as wide as it needs to be.
    ...(horizontal === true ? { flexDirection: "row", width: "max-content" } : {}),
    ...(Predicate.isObject(contentContainerStyle) ? cssFromNative({ ...contentContainerStyle }) : {})
  }
  return h.div.class("g-native").style(content).children(children)
}

/** A view, a text or a scroll view, with what VoiceOver reads of it said in ARIA. */
const drawView = <M>(
  h: Html.H<M>,
  node: NativeElement<M>,
  { children, insideText, isText, key, press }: DrawnParts<M>
) => {
  const { accessibilityState, accessibilityValue } = node.props
  const role = node.props["role"] ?? node.props["accessibilityRole"]
  // The kit's link says nothing here of where it goes: it asks the app's router, which a preview doesn't have. The
  // keyboard still stops at it, as VoiceOver does.
  const isLink = role === "link" && press === undefined
  // A place to put things takes a press and holds buttons of its own, so it can't be one.
  const isButton = press !== undefined || (isPressedByPart(node) && role !== "group")
  const base = isButton
    ? withPartPresses(node, h.button.attr("type", "button").on("click", press ?? (() => undefined)))
    : isLink
      ? h.a.attr("tabindex", "0")
      : insideText
        ? h.span
        : h.div
  const pressed = pressedOpacity(node)
  const value = Predicate.hasProperty(accessibilityValue, "text") ? accessibilityValue.text : undefined
  const isScroll = node.tag === "scroll"
  return base
    .key(key)
    .class("g-native", isText && "g-native-text", isScroll && "g-native-scroll")
    .class(node.props["numberOfLines"] === 1 && "g-native-line")
    .attr("role", isButton ? pressedRoles.get(role) : roles.get(role))
    .attr("aria-label", !isButton && role === undefined ? undefined : wordsOf(node.props["accessibilityLabel"]))
    .attr(valued.has(role) ? "aria-valuetext" : "aria-description", wordsOf(value ?? node.props["accessibilityHint"]))
    .attr("aria-checked", ariaFlag(flagOf(accessibilityState, "checked")))
    .attr("aria-expanded", ariaFlag(flagOf(accessibilityState, "expanded")))
    .attr("aria-hidden", ariaOn(node.props["accessibilityElementsHidden"] === true))
    .attr("aria-disabled", ariaOn(flagOf(accessibilityState, "disabled") === true))
    .attrs(selectedAttrs(role, isButton, flagOf(accessibilityState, "selected")))
    .style({ ...cssFromNative(node.props, notStyle), ...(pressed === undefined ? {} : { "--pressed": pressed }) })
    .children(isScroll ? scrolled(h, node, children) : children)
}

const draw = <M>(
  h: Html.H<M>,
  node: View.Node<M, Router.Router>,
  insideText: boolean,
  at: string
): View.Content<M, never> => {
  if (node._tag === "Text") return node
  if (node._tag === "Child") return drawComponent(h, node, at)
  if (node._tag !== "Element") throw new Error(`The iOS preview can't draw a ${node._tag}.`)
  const key = node.elementKey ?? at
  const control = controls.get(node.tag)
  if (control !== undefined) return control(h, node, key)
  if (!KNOWN_CONTAINER_TAGS.has(node.tag)) {
    throw new Error(`The iOS preview can't draw a ${node.tag}. Add it to nativeControls.ts.`)
  }
  const isText = node.tag === "text"
  const press = pressOf(node)
  const children = node.children.map((child, i) => draw(h, child, isText, `native-${i}`))
  if (node.tag === "modal") return modalWindow(h, node, key).children(children)
  return drawView(h, node, { key, children, isText, insideText, press })
}

/** The HTML for a view built with the native `h`. */
export const NativeView = <M>(h: Html.H<M>, render: (native: Native.Tags<M>) => NativeContent<M>) => {
  // SAFETY: `tags` are the builders a component's native `h` holds. The library types them for no message in particular.
  const native = Native.tags as unknown as Native.Tags<M>
  return draw(h, View.toNode(render(native)), false, "native")
}
