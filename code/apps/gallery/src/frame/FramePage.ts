import { Text } from "@tutor/design-system/web"
import { Effect, Schema, Stream } from "effect"
import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { resolveState, resolveVariants } from "../core/exhibit.ts"
import { decodeFrameHash, FrameConfig, GalleryBridge, SyncChange, SyncPayload } from "../core/protocol.ts"
import { exhibitById } from "../exhibits/registry.ts"
import { SurfaceView, VariantSheet } from "./SurfaceView.ts"

export const FrameMessage = UiSchema.TaggedEnum({
  ChangedHash: { hash: Schema.String },
  /** Something inside the exhibit was pressed. */
  ChangedExhibit: { change: SyncChange }
})

/** Tells the gallery around this frame, so the other frames follow. A frame opened by itself has nobody to tell. */
export class TellGallery extends Command.Service<TellGallery>()("@tutor/gallery/frame/FramePage/TellGallery", {
  args: SyncPayload.fields
}) {
  static readonly layer = this.toLayer(
    Effect.map(GalleryBridge, (bridge) => (payload) => Effect.as(bridge.emitSync(payload), Component.noop))
  )
}

/** One exhibit on one surface: the whole page inside each of the gallery's frames. Its hash says what to show. */
export const FramePageNoDeps = Html.component({
  name: "FramePage",
  props: Schema.Struct({ hash: Schema.String }),
  model: FrameConfig,
  message: FrameMessage
}).make({
  init: ($) => decodeFrameHash($.props.hash, ""),
  update: {
    ChangedHash: (_, { hash }) => decodeFrameHash(hash, ""),
    ChangedExhibit: ($, { change }) =>
      $.evolve({
        ...(change.state === undefined ? {} : { state: change.state }),
        ...(change.variants === undefined ? {} : { variants: change.variants })
      }).run(TellGallery.make({ kind: "tutor-gallery-sync", exhibit: $.model.exhibit, ...change }))
  },
  subscriptions: () => [
    Subscription.make(
      "hash",
      Stream.unwrap(GalleryBridge.use((bridge) => Effect.succeed(bridge.hashChanges))).pipe(
        Stream.map((hash) => FrameMessage.ChangedHash({ hash }))
      )
    )
  ],
  view: (h, config) => {
    const exhibit = exhibitById(config.exhibit)
    const page = h.div
      .class("g-frame")
      .attr("data-theme", config.theme)
      .attr("data-surface", config.surface)
      .attr("data-cvd", config.cvd)
      .attr("data-motion", config.reducedMotion ? "reduce" : undefined)
      .attr("data-parts", config.showParts ? "" : undefined)
    if (exhibit === undefined) return page.children(Text(h).children(`There is no exhibit called "${config.exhibit}".`))
    const ctx = {
      instance: "frame",
      surface: config.surface,
      theme: config.theme,
      state: resolveState(exhibit, config.state),
      variants: resolveVariants(exhibit, config.variants),
      onSync: (change: SyncChange) => FrameMessage.ChangedExhibit({ change })
    }
    if (!config.matrix || exhibit.coversPage === true) return page.children(SurfaceView(h, exhibit, ctx))
    return page.children(h.div.class("g-web").children(exhibit.renderMatrix?.(h, ctx) ?? VariantSheet(h, exhibit, ctx)))
  }
})

export const FramePage = FramePageNoDeps.pipe(Component.provide(TellGallery.layer))

/** The props for the page as it opens, from its address. */
export const framePageProps = GalleryBridge.use((bridge) => Effect.map(bridge.currentHash, (hash) => ({ hash })))
