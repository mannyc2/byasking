import { Text } from "@tutor/design-system/web"
import { Effect, Schema, Stream } from "effect"
import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { resolveState, resolveVariants } from "../core/exhibit.ts"
import {
  decodeFrameHash,
  encodeFrameHash,
  FrameConfig,
  GalleryBridge,
  SyncChange,
  SyncPayload
} from "../core/protocol.ts"
import { LOADERS } from "../exhibits/loaders.ts"
import { exhibitById } from "../exhibits/registry.ts"
import { ExhibitPage } from "./ExhibitPage.ts"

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

/** A page for each exhibit, whose code comes the first time a frame shows it. */
const pages = new Map(
  Object.entries(LOADERS).map(([id, load]) => [id, Component.lazy(id, () => load().then(ExhibitPage))])
)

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
        ...(change.variants === undefined ? {} : { variants: { ...$.model.variants, ...change.variants } })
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
    const Page = pages.get(config.exhibit)
    const page = h.div
      .class("g-frame")
      .attr("data-theme", config.theme)
      .attr("data-surface", config.surface)
      .attr("data-motion", config.reducedMotion ? "reduce" : undefined)
      .attr("data-parts", config.showParts ? "" : undefined)
    if (exhibit === undefined || Page === undefined) {
      return page.children(Text(h).children(`There is no exhibit called "${config.exhibit}".`))
    }
    const { matrix, surface, theme } = config
    return page.children(
      Page(h, {
        key: exhibit.id,
        props: {
          surface,
          theme,
          matrix,
          here: encodeFrameHash(config),
          state: resolveState(exhibit, config.state),
          variants: resolveVariants(exhibit, config.variants)
        },
        onEmit: { Changed: ({ change }) => FrameMessage.ChangedExhibit({ change }) },
        fallback: ({ _tag }) =>
          Text(h, { tone: "muted" })
            .attr("role", "status")
            .children(
              _tag === "Failure" ? "This exhibit didn't load. Reload the page to try again." : "Loading this exhibit."
            )
      })
    )
  }
})

export const FramePage = FramePageNoDeps.pipe(Component.provide(TellGallery.layer))

/** The props for the page as it opens, from its address. */
export const framePageProps = GalleryBridge.use((bridge) => Effect.map(bridge.currentHash, (hash) => ({ hash })))
