/** Moving things between places on the web, with a pointer, a finger or the keyboard. */
import { Schema } from "effect"
import { Command, type Component, Mount, Renderer, UiSchema, type View } from "effect/ui"
import { Html, HtmlCommand } from "effect/ui/html"
import { Sortable } from "effect/ui/kit"
import {
  type DragAreaOptions,
  dragIdle,
  DragMove,
  dragNow,
  DragState,
  DragStep,
  dragStep,
  dropMark,
  DropPlace,
  isDragKey
} from "../options/drag.ts"
import type { El, ElWithChildren } from "./layout.ts"
import { Announce } from "./scroll.ts"

const Item = Renderer.ref("DragItem")

const flag = (on: boolean) => (on ? "" : undefined)

/** What the kit's tracker reports, as a step of ours. Its lists are our places. */
const stepOf = (event: Sortable.Event): DragStep => {
  switch (event._tag) {
    case "Started":
      return DragStep.PickedUp({ item: event.id })
    case "Over":
      return DragStep.PointedAt({ to: { place: event.to.list, index: event.to.index } })
    case "Out":
      return DragStep.PointedAt({ to: null })
    case "Dropped":
      return DragStep.PutDown()
    case "Cancelled":
      return DragStep.Cancelled()
  }
}

/**
 * Keeps only the move in progress. The pointer is followed by the kit's
 * tracker, which also scrolls at an edge and swallows the click of a release.
 */
const DragBox = Html.component({
  name: "DragArea",
  props: Schema.Struct({
    places: Schema.Array(DropPlace),
    axis: Schema.Literals(["horizontal", "vertical"]),
    disabled: Schema.Boolean
  }),
  model: DragState,
  message: DragStep,
  events: UiSchema.TaggedEnum({ Moved: { move: DragMove } }),
  restore: false
}).make({
  init: () => dragIdle,
  update: ($, step) => {
    const { axis, disabled, places } = $.props
    const { move, state } = dragStep($.model, disabled ? DragStep.Cancelled() : step, places, axis)
    if (move === undefined) return state
    const moved = $.set(state).emit({ _tag: "Moved", move })
    // In another place it's another element, and the keyboard goes with it.
    return DragStep.is("PutDown")(step)
      ? moved
      : moved.run(HtmlCommand.Focus.make({ ref: Item.at(move.item) }).pipe(Command.asNoop))
  },
  parts: (p, model) => {
    const { axis, disabled, places } = p.props
    const state = disabled ? dragIdle : dragNow(model, places)
    const holding = DragState.is("Idle")(state) ? undefined : state
    const mark = dropMark(state, places)
    return {
      said: state.said,
      root: p.part("div", (b) => {
        const root = b.onMount(Sortable.TrackDrag({ disabled, orientation: axis }).pipe(Mount.map(stepOf)))
        // The keys are gone once the focus is, so nothing is left held without them.
        return holding?.by === "key"
          ? root.on("focusout", ({ within }) => (within ? undefined : DragStep.Cancelled()))
          : root
      }),
      place: p.part((b, id: string) => {
        const place = b.attrs({
          role: "group",
          "aria-label": places.find((each) => each.id === id)?.label,
          [Sortable.list]: id,
          "data-over": flag(mark?.place === id)
        })
        return holding === undefined || holding.by === "pointer"
          ? place
          : place.on("click", DragStep.PressedPlace({ place: id }))
      }),
      item: p.part((b, id: string) => {
        const item = b
          .attrs({
            [Sortable.item]: id,
            "data-axis": axis,
            "data-disabled": flag(disabled),
            "data-held": flag(holding?.item === id),
            "data-drop": mark?.beside?.item === id ? mark.beside.side : undefined
          })
          .ref(Item.at(id))
        if (disabled) return item
        return item
          .attrs({
            [Sortable.handle]: "",
            role: "button",
            tabindex: "0",
            "aria-roledescription": "draggable",
            "aria-pressed": holding?.item === id ? "true" : "false"
          })
          .on("click", DragStep.PressedItem({ item: id, by: "press" }))
          .on(
            "keydown",
            (payload) => {
              const { alt, composing, ctrl, key, meta, repeat } = payload as Html.KeyPayload
              if (alt || composing || ctrl || meta) return undefined
              // Held down, Space would pick it up and put it down over and over.
              if (key === "Enter" || key === " ")
                return repeat ? undefined : DragStep.PressedItem({ item: id, by: "key" })
              return holding !== undefined && isDragKey(key) ? DragStep.PressedKey({ key }) : undefined
            },
            { preventDefault: true }
          )
      })
    }
  }
})

/** What `DragArea` hands to what it draws, for `draggable` and `dropTarget`. */
export type Dragging = Component.Headless.Parts<typeof DragBox>

/**
 * Where things can be moved about. `draw` draws the places with `dropTarget`
 * and what's in them with `draggable`, in the order the options give.
 */
export const DragArea = <M>(h: Html.H<M>, o: DragAreaOptions<M>, draw: (dragging: Dragging) => View.Input<M>) =>
  DragBox(h, {
    key: o.key,
    props: { places: o.places, axis: o.axis ?? "vertical", disabled: o.disabled ?? false },
    onEmit: { Moved: ({ move }) => o.onMove(move) },
    view: (dragging) =>
      dragging.root(h.div.class("p-drag-area")).children(draw(dragging), Announce(h, { text: dragging.said }))
  })

/**
 * Makes an element something the learner can move, such as a `Node`. It
 * becomes a button that picks itself up, so it can't have a press of its own
 * or hold anything that's pressed.
 */
export const draggable = <B extends El>(dragging: Dragging, item: string, el: B) =>
  dragging.item(el.key(item).class("p-drag"), item)

/** Makes an element a place things can be put, such as a `Stack`. Its children are the things in it. */
export const dropTarget = <B extends ElWithChildren>(dragging: Dragging, place: string, el: B) =>
  dragging.place(el.key(place).class("p-drop"), place)
