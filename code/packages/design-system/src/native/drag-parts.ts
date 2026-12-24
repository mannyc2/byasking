/** What dragging on iOS needs besides the move itself: where everything is, and the line where a thing would land. */
import * as Native from "@effect/ui-native/Native"
import { Effect, Option, Schema } from "effect"
import { Command, Renderer } from "effect/ui"
import type { Axis } from "../options/layout.ts"
import { color } from "./theme.ts"

export const Item = Native.ref("DragItem")
export const Place = Native.ref("DropPlace")

const Box = Schema.Struct({
  id: Schema.String,
  x: Schema.Finite,
  y: Schema.Finite,
  width: Schema.Finite,
  height: Schema.Finite
})
export const Boxes = Schema.Struct({ places: Schema.Array(Box), items: Schema.Array(Box) })
export type Boxes = typeof Boxes.Type
export const noBoxes: Boxes = { places: [], items: [] }

/** Where everything is on the screen. iOS has no hit test of its own to ask, so the finger is compared with these. */
export const Measure = Command.make(
  "DragArea.measure",
  { args: { places: Schema.Array(Schema.String), items: Schema.Array(Schema.String) } },
  Effect.fnUntraced(function* ({ items, places }) {
    const refs = yield* Renderer.Refs
    const host = yield* Native.Host
    const boxOf = (ref: typeof Item) => (id: string) =>
      Effect.map(refs.lookup(ref.at(id)), (node) => {
        const box = Option.isSome(node) ? host.measure(node.value) : undefined
        return box === undefined ? [] : [{ id, x: box.x, y: box.y, width: box.width, height: box.height }]
      })
    const boxes: Boxes = {
      places: (yield* Effect.forEach(places, boxOf(Place), { concurrency: 1 })).flat(),
      items: (yield* Effect.forEach(items, boxOf(Item), { concurrency: 1 })).flat()
    }
    return boxes
  })
)

const THICK = 2
const OFF = -5

/** Where a thing would land, on the near edge of the one beside it. A part has no `h` to make it from. */
export const LandingLine = (side: "before" | "after", axis: Axis) =>
  new Native.ViewElement<never, never, Native.ViewEvents, "view">("view")
    .key("landing")
    .prop("accessibilityElementsHidden", true)
    .style({
      position: "absolute",
      backgroundColor: color.text,
      ...(axis === "horizontal"
        ? { top: 0, bottom: 0, width: THICK, ...(side === "before" ? { left: OFF } : { right: OFF }) }
        : { left: 0, right: 0, height: THICK, ...(side === "before" ? { top: OFF } : { bottom: OFF }) })
    })
