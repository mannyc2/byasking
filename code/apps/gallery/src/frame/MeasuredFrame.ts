import { Effect, Queue, Schema, Stream } from "effect"
import { Mount, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"

const MeasuredFrameMessage = UiSchema.TaggedEnum({ LaidOut: { width: Schema.Finite } })

/** The element's width, now and each time it changes. */
const Width = Mount.makeStream("Width", {}, (element: HTMLElement) =>
  Stream.callback<MeasuredFrameMessage>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        const observer = new ResizeObserver(([entry]) => {
          if (entry !== undefined) {
            Queue.offerUnsafe(queue, MeasuredFrameMessage.LaidOut({ width: entry.contentRect.width }))
          }
        })
        observer.observe(element)
        return observer
      }),
      (observer) => Effect.sync(() => observer.disconnect())
    )
  )
)
type MeasuredFrameMessage = typeof MeasuredFrameMessage.Type

const box = { display: "flex", flexDirection: "column", alignSelf: "stretch", minWidth: "0" }

/**
 * What the design system's native `Measured` does on a phone, done by the browser. It measures a box of its own, which
 * is there whatever the view inside becomes. A phone has no such box, so it's laid out as that view would be: as wide
 * as its column.
 */
export const MeasuredFrame = Html.component({
  name: "MeasuredFrame",
  model: Schema.Struct({ width: Schema.Finite }),
  message: MeasuredFrameMessage
}).make({
  init: () => ({ width: 0 }),
  update: { LaidOut: ($, { width }) => (width === $.model.width ? $.model : { width }) },
  parts: (p, { width }) => ({ width, frame: p.part("div", (b) => b.style(box).onMount(Width())) })
})
