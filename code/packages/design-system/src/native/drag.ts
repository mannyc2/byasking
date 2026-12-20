/** Moving things between places on iOS, by a press on each end or by holding and dragging. */
import * as Native from "@effect/ui-native/Native"
import * as AccessibilityInfo from "@effect/ui-native/kit/AccessibilityInfo"
import { boxShadow } from "@effect/ui-native/kit/Css"
import { Pan } from "@effect/ui-native/kit/Pan"
import { Pressable as KitPressable } from "@effect/ui-native/kit/Pressable"
import { Schema } from "effect"
import { Command, type Component, UiSchema } from "effect/ui"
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
  spotAt
} from "../options/drag.ts"
import { layout, radius, space } from "../tokens.ts"
import { Boxes, Item, LandingLine, Measure, noBoxes, Place } from "./drag-parts.ts"
import { Announce } from "./scroll.ts"
import { color, kitHelper, pressedStyle } from "./theme.ts"

const Message = UiSchema.TaggedEnum({
  Stepped: { step: DragStep },
  /** A finger moved the thing it holds. */
  Dragged: { item: Schema.String, x: Schema.Finite, y: Schema.Finite, dx: Schema.Finite, dy: Schema.Finite },
  Measured: { boxes: Boxes },
  /** VoiceOver's own action, which moves a thing in one go. */
  Nudged: { item: Schema.String, key: Schema.String }
})
const stepped = (step: DragStep) => Message.Stepped({ step })

const Model = Schema.Struct({
  drag: DragState,
  /** Measured when a finger starts to drag, and not again, since the screen can't scroll under it. */
  boxes: Boxes,
  /** How far the finger has taken it. */
  by: Schema.Struct({ x: Schema.Finite, y: Schema.Finite })
})
type Model = typeof Model.Type

const still: Model = { drag: dragIdle, boxes: noBoxes, by: { x: 0, y: 0 } }

/** In another place it's another view, and VoiceOver goes with it. */
const follow = (item: string) => AccessibilityInfo.Focus.make({ ref: Item.at(item) }).pipe(Command.asNoop)

const DragBox = Native.component({
  name: "DragArea",
  props: Schema.Struct({
    places: Schema.Array(DropPlace),
    axis: Schema.Literals(["horizontal", "vertical"]),
    disabled: Schema.Boolean
  }),
  model: Model,
  message: Message,
  events: UiSchema.TaggedEnum({ Moved: { move: DragMove } }),
  restore: false
}).make({
  init: () => still,
  update: {
    Stepped: ($, { step }) => {
      const { axis, disabled, places } = $.props
      const { move, state } = dragStep($.model.drag, disabled ? DragStep.Cancelled() : step, places, axis)
      const next = $.set(DragState.is("Idle")(state) ? { ...still, drag: state } : { ...$.model, drag: state })
      if (move === undefined) return next
      const moved = next.emit({ _tag: "Moved", move })
      return DragStep.is("PutDown")(step) ? moved : moved.run(follow(move.item))
    },
    Dragged: ($, { dx, dy, item, x, y }) => {
      const { axis, places } = $.props
      const now = dragNow($.model.drag, places)
      if (DragState.is("Idle")(now) || now.item !== item) return $.model
      const by = { x: dx, y: dy }
      // A press picked it up, and now the finger takes it on.
      if (now.by !== "pointer") {
        const { state } = dragStep(now, DragStep.PickedUp({ item }), places, axis)
        return $.set({ drag: state, boxes: noBoxes, by }).run(
          Measure.make({
            places: places.map(({ id }) => id),
            items: places.flatMap(({ items }) => items.map(({ id }) => id))
          }).pipe(Command.map((boxes) => Message.Measured({ boxes })))
        )
      }
      // Until everything is measured there's nothing to be over.
      if ($.model.boxes.places.length === 0) return $.evolve({ by })
      const to = spotAt({ x, y }, $.model.boxes, places, item, axis)
      return $.evolve({ by, drag: dragStep(now, DragStep.PointedAt({ to }), places, axis).state })
    },
    Measured: ($, { boxes }) => $.evolve({ boxes }),
    Nudged: ($, { item, key }) => {
      const { axis, disabled, places } = $.props
      if (disabled) return $.model
      const held = dragStep(dragIdle, DragStep.PressedItem({ item, by: "press" }), places, axis)
      const aimed = dragStep(held.state, DragStep.PressedKey({ key }), places, axis)
      const { move, state } = dragStep(aimed.state, DragStep.PutDown(), places, axis)
      const next = $.set({ ...still, drag: state })
      return move === undefined ? next : next.emit({ _tag: "Moved", move }).run(follow(item))
    }
  },
  parts: (p, model) => {
    const { axis, disabled, places } = p.props
    const state = disabled ? dragIdle : dragNow(model.drag, places)
    const held = DragState.is("Idle")(state) ? undefined : state
    const mark = dropMark(state, places)
    return {
      said: state.said,
      root: p.part("view", (b) => b.style({ gap: space[4] })),
      place: p.part("view", (b, id: string) => {
        const place = places.find((each) => each.id === id)
        const over = mark?.place === id
        const open = held !== undefined && held.by !== "pointer"
        const box = b.ref(Place.at(id)).style({
          minHeight: layout.touchTarget + 2 * space[2],
          // The 2 px ring takes a pixel from the padding, so nothing moves when it appears.
          padding: over ? space[2] - 1 : space[2],
          borderWidth: over ? 2 : 1,
          borderColor: over ? color.text : color.lineStrong,
          borderRadius: radius[2]
        })
        if (!open) return box.props({ role: "group", accessibilityLabel: place?.label })
        // VoiceOver can't reach what's inside an accessible view, so only an empty place is one.
        const empty = place?.items.length === 0
        return KitPressable({ view: box }, { onPress: stepped(DragStep.PressedPlace({ place: id })) }).props({
          role: empty ? "button" : "group",
          accessible: empty,
          accessibilityLabel: empty ? `Put it in ${place.label}` : place?.label
        })
      }),
      item: p.part("view", (b, id: string) => {
        const mine = held?.item === id
        const side = mark?.beside?.item === id ? mark.beside.side : undefined
        const item = b
          .ref(Item.at(id))
          .style(
            mine
              ? {
                  zIndex: 1,
                  boxShadow: boxShadow(
                    [
                      { spreadDistance: 3, color: color.surface },
                      { spreadDistance: 5, color: color.text }
                    ].map((ring) => ({ offsetX: 0, offsetY: 0, ...ring }))
                  ),
                  transform: [{ translateX: model.by.x }, { translateY: model.by.y }]
                }
              : {}
          )
          .children(side !== undefined && LandingLine(side, axis))
        if (disabled) return item
        const pressable = KitPressable(
          { view: item },
          {
            onPress: stepped(DragStep.PressedItem({ item: id, by: "press" })),
            onLongPress: mine ? undefined : stepped(DragStep.PressedItem({ item: id, by: "press" })),
            props: { delayLongPress: 300, pressedStyle: mine ? {} : pressedStyle }
          }
        )
          .props({
            role: "button",
            accessible: true,
            accessibilityHint: mine ? "Puts it down" : held === undefined ? "Picks it up" : "Puts the other one here",
            accessibilityState: { selected: mine },
            accessibilityActions: [
              { name: "back", label: "Move back" },
              { name: "on", label: "Move on" }
            ]
          })
          .on("accessibilityAction", ({ actionName }) => {
            if (actionName !== "back" && actionName !== "on") return undefined
            const [back, on] = axis === "horizontal" ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"]
            return Message.Nudged({ item: id, key: actionName === "back" ? back : on })
          })
        // A finger that only moves scrolls the screen. One that has held the thing drags it.
        return Pan(
          { view: pressable },
          {
            props: { threshold: 2, cancelable: false },
            onStart: ({ dx, dy, moveX, moveY }) =>
              mine ? Message.Dragged({ item: id, x: moveX, y: moveY, dx, dy }) : undefined,
            onMove: ({ dx, dy, moveX, moveY }) => Message.Dragged({ item: id, x: moveX, y: moveY, dx, dy }),
            onEnd: stepped(DragStep.PutDown()),
            onCancel: stepped(DragStep.Cancelled())
          }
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
export const DragArea = <M>(
  h: Native.Tags<M>,
  o: DragAreaOptions<M>,
  draw: (dragging: Dragging) => Native.NoTextInput<M>
) =>
  DragBox(kitHelper(h), {
    key: o.key,
    props: { places: o.places, axis: o.axis ?? "vertical", disabled: o.disabled ?? false },
    onEmit: { Moved: ({ move }) => o.onMove(move) },
    view: (dragging) => dragging.root(h.view).children(draw(dragging), Announce(h, { text: dragging.said }))
  })

type ViewBuilder<M> = Native.ViewElement<M, never, Native.ViewEvents, "view">

/**
 * Makes a view something the learner can move, such as a `Node`. A press
 * picks it up and the next says where it goes. Held for a moment, it follows
 * the finger. It can't have a press of its own or hold anything that's pressed.
 */
export const draggable = <M>(dragging: Dragging, item: string, el: ViewBuilder<M>) => dragging.item(el.key(item), item)

/** Makes a view a place things can be put, such as a `Stack`. Its children are the things in it. */
export const dropTarget = <M>(dragging: Dragging, place: string, el: ViewBuilder<M>) =>
  dragging.place(el.key(place), place)
