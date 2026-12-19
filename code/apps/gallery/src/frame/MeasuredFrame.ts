import { Effect, Queue, Schema, Stream } from "effect"
import { Mount, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"

const MeasuredFrameMessage = UiSchema.TaggedEnum({ LaidOut: { width: Schema.Finite } })

/** The width of the view inside, now and each time it changes. */
const Width = Mount.makeStream("Width", {}, (element: HTMLElement) =>
  Stream.callback<MeasuredFrameMessage>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        const observer = new ResizeObserver(([entry]) => {
          if (entry !== undefined) {
            Queue.offerUnsafe(queue, MeasuredFrameMessage.LaidOut({ width: entry.contentRect.width }))
          }
        })
        if (element.firstElementChild !== null) observer.observe(element.firstElementChild)
        return observer
      }),
      (observer) => Effect.sync(() => observer.disconnect())
    )
  )
)
type MeasuredFrameMessage = typeof MeasuredFrameMessage.Type

/** What the design system's native `Measured` does on a phone, done by the browser. Its own box has no part in the layout, since a phone has no such box. */
export const MeasuredFrame = Html.component({
  name: "MeasuredFrame",
  model: Schema.Struct({ width: Schema.Finite }),
  message: MeasuredFrameMessage
}).make({
  init: () => ({ width: 0 }),
  update: { LaidOut: ($, { width }) => (width === $.model.width ? $.model : { width }) },
  parts: (p, { width }) => ({ width, frame: p.part("div", (b) => b.style({ display: "contents" }).onMount(Width())) })
})
