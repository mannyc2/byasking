/**
 * Runs the logic of a headless iOS component in a page, such as the one that moves things in a `DragArea`. Its parts
 * put their handlers on native views, each with the instance it belongs to. A press reaches that instance from here.
 * Holding and dragging, which only a phone's touches do, stay out: a press on each end moves the same things.
 */
import { Predicate } from "effect"
import { Component, type Router, View } from "effect/ui"
import { Html } from "effect/ui/html"

/** It needs nothing from the phone but a finger, so it runs here too. */
type Headed = Component.Headless<unknown, unknown, unknown, never, never, never, never, never, never, unknown, unknown>
export const isHeaded = (u: unknown): u is Headed => Component.isHeadless(u)

/** Puts a press on what's drawn for a native view, as the instance that has the press. */
type Wire = View.Part<string, [press: View.Handler<unknown, unknown>]>

/** How each instance takes a press, by the owner its parts stamp on the views they're put on. */
const wires = new WeakMap<View.Owner, Wire>()

const pressOf = ({ handlers }: View.Owned) => handlers["press"]

/** Whether a part made this view something to press. */
export const isPressedByPart = (node: View.Element<unknown, unknown>) =>
  node.owned?.some((layer) => pressOf(layer) !== undefined) ?? false

/** What's drawn for a view, with the presses its parts gave it. */
export const withPartPresses = <B extends View.PartTarget<string>>(node: View.Element<unknown, unknown>, drawn: B) => {
  let element: B | ReturnType<B["attr"]> = drawn
  for (const layer of node.owned ?? []) {
    const press = pressOf(layer)
    const wire = wires.get(layer.owner)
    if (press !== undefined && wire !== undefined) element = wire(element, press)
  }
  return element
}

const runnerOf = (component: Headed) =>
  Html.component({
    name: component.definition.name,
    props: component.props,
    model: component.model,
    message: component.message,
    events: component.events
  }).make({
    init: ($): unknown => component.init($.props).model,
    // Its commands move VoiceOver's focus and measure the screen, and a page has neither.
    update: ($, message) => {
      // SAFETY: `message` was decoded by this component's own schema, or came from one of its own parts.
      const next = component.update($.model, message as never, $.props)
      const model: unknown = next.model
      return $.set(model).emit(...next.events)
    },
    parts: (p, model) => {
      const owner: View.Owner = { path: p.id("native"), depth: 0 }
      const pressed = p.part((b, press: View.Handler<unknown, unknown>) =>
        b.on("click", () => (Predicate.isFunction(press) ? press({ x: 0, y: 0 }) : press))
      )
      wires.set(owner, pressed)
      // Held apart, so what the native parts would need of a phone isn't asked of the page.
      const native: unknown = component.parts(model, p.props, { owner })
      return { native }
    }
  })

/** One runner per component, so a redraw finds the instance that's already up and its state. */
const runners = new WeakMap<Headed, ReturnType<typeof runnerOf>>()

/** The component as a child of the page's view. `draw` draws what its consumer makes of the parts. */
export const HeadlessPreview = <M>(
  h: Html.H<M>,
  component: Headed,
  { key, onEmit, props, view }: View.Child<M, Router.Router>,
  draw: (node: View.Node<M, Router.Router>) => View.Content<M, never>
): View.Content<M, never> => {
  const runner = runners.get(component) ?? runnerOf(component)
  runners.set(component, runner)
  const drawn = ({ native }: { readonly native: unknown }): View.Content<M, never> =>
    view === undefined ? View.text("") : draw(View.toNode(view(native)))
  return runner(h, { key, props, onEmit, view: drawn })
}
