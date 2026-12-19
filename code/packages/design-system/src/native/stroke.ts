/**
 * Lines that aren't level. React Native draws only boxes, so a curve here is
 * short boxes turned to follow it. That needs the width in points, which a
 * view only learns once it's laid out.
 */
import * as Native from "@effect/ui-native/Native"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"

const MeasuredMessage = UiSchema.TaggedEnum({ LaidOut: { width: Schema.Finite } })

/** Tells its view how wide it is. The width is 0 until the first layout. */
export const Measured = Native.component({
  name: "Measured",
  model: Schema.Struct({ width: Schema.Finite }),
  message: MeasuredMessage
}).make({
  init: () => ({ width: 0 }),
  update: { LaidOut: ($, { width }) => (width === $.model.width ? $.model : { width }) },
  parts: (p, { width }) => ({
    width,
    frame: p.part("view", (b) => b.on("layout", ({ layout }) => MeasuredMessage.LaidOut({ width: layout.width })))
  })
})

export interface Spot {
  readonly left: number
  readonly top: number
}

/** A line through `spots`, in points. `dashed` leaves out every other piece. */
export const strokes = <M>(
  h: Native.Tags<M>,
  spots: ReadonlyArray<Spot>,
  { color, dashed, thickness }: { readonly color: Native.Color; readonly thickness: number; readonly dashed?: boolean }
) =>
  spots.slice(1).map((end, i) => {
    if (dashed === true && i % 2 === 1) return null
    const start = spots[i] ?? end
    const [across, down] = [end.left - start.left, end.top - start.top]
    // Longer by its thickness, so the rounded ends overlap and no corner shows.
    const length = Math.ceil(Math.hypot(across, down) + thickness)
    return h.view.key(`stroke-${i}`).style({
      position: "absolute",
      left: 0,
      top: 0,
      width: length,
      height: thickness,
      borderRadius: thickness / 2,
      backgroundColor: color,
      // Layout rounds to whole pixels, which would make a curve wobble. A transform doesn't.
      transform: [
        { translateX: (start.left + end.left - length) / 2 },
        { translateY: (start.top + end.top - thickness) / 2 },
        { rotate: `${Math.atan2(down, across)}rad` }
      ]
    })
  })
