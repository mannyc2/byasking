import { Effect, identity, Schema, Stream } from "effect"
import { Component, Mount } from "effect/ui"
import { type Html, HtmlMount } from "effect/ui/html"
import { type FrameConfig, frameUrl } from "../core/protocol.ts"

/**
 * Points a frame at its exhibit once it nears the screen, then again whenever the controls change it. Only the hash
 * differs, so the page isn't loaded again, and replacing it keeps each change out of the browser's history.
 */
export const ShowExhibit = Mount.make(
  "ShowExhibit",
  { args: { url: Schema.String } },
  (frame: HTMLIFrameElement, _args, changes) =>
    HtmlMount.onScreen(frame, { rootMargin: "400px" }).pipe(
      Stream.filter(identity),
      Stream.take(1),
      Stream.runDrain,
      Effect.andThen(
        Stream.runForEach(changes, ({ url }) => Effect.sync(() => frame.contentWindow?.location.replace(url)))
      ),
      Effect.as(Component.noop)
    )
)

const px = (n: number) => `${n}px`

/**
 * An exhibit in a page of its own, so media queries and `vh` see the width it's given and not the gallery's. `scale`
 * shrinks the picture and leaves the layout alone. A `pinned` one can't be pressed.
 *
 * Colour vision is a filter on the frame itself. One inside it would miss what opens over the page, since the browser
 * draws dialogs, menus and popovers in a layer that no filter on the page reaches.
 */
export const ExhibitFrame = <M>(
  h: Html.H<M>,
  o: {
    readonly title: string
    readonly config: FrameConfig
    /** Null fills the space there is. */
    readonly width: number | null
    readonly height: number
    readonly scale?: number
    readonly pinned?: boolean
  }
) => {
  const scale = o.scale ?? 1
  return h.div
    .class("s-frame")
    .style({
      width: o.width === null ? "100%" : px(Math.round(o.width * scale)),
      height: px(Math.round(o.height * scale))
    })
    .children(
      h.iframe
        .attr("title", o.title)
        .attr("data-cvd", o.config.cvd)
        .attr("inert", o.pinned === true ? "" : undefined)
        .style({
          width: o.width === null ? "100%" : px(o.width),
          height: px(o.height),
          transform: scale === 1 ? undefined : `scale(${scale})`
        })
        .onMount(ShowExhibit({ url: frameUrl(o.config) }))
    )
}
