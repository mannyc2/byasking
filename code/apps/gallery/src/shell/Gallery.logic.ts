import { Effect, Schema, Stream } from "effect"
import { Component, Router, Subscription, UiSchema } from "effect/ui"
import { defaultState, defaultVariants, type ExhibitMeta, resolveState, resolveVariants } from "../core/exhibit.ts"
import { type FrameConfig, GalleryBridge, SyncPayload } from "../core/protocol.ts"
import { GalleryRoute } from "../core/routes.ts"
import { CvdMode, type GalleryMode, type SurfaceId, ThemeName, ViewportId } from "../core/surfaces.ts"
import { DEFAULT_EXHIBIT, exhibitById } from "../exhibits/registry.ts"

export const GalleryModel = Schema.Struct({
  route: GalleryRoute,
  query: Schema.String,
  viewport: ViewportId,
  theme: ThemeName,
  cvd: CvdMode,
  reducedMotion: Schema.Boolean,
  showParts: Schema.Boolean,
  state: Schema.String,
  variants: Schema.Record(Schema.String, Schema.String)
})
export type GalleryModel = typeof GalleryModel.Type

export const GalleryMessage = UiSchema.TaggedEnum({
  ChangedRoute: { route: GalleryRoute },
  Searched: { query: Schema.String },
  PickedViewport: { viewport: ViewportId },
  PickedTheme: { theme: ThemeName },
  PickedVision: { cvd: CvdMode },
  ToggledMotion: {},
  ToggledParts: {},
  PickedState: { state: Schema.String },
  PickedVariant: { key: Schema.String, value: Schema.String },
  /** Something was pressed inside a frame. */
  Synced: { payload: SyncPayload }
})
export type GalleryMessage = typeof GalleryMessage.Type

export interface Place {
  readonly mode: GalleryMode
  /** None for an address that names no exhibit we have. */
  readonly exhibit: ExhibitMeta | undefined
}

/** Which exhibit a page shows, and how. */
export const placeOf = (route: GalleryRoute): Place =>
  GalleryRoute.match(route, {
    Home: (): Place => ({ mode: "inspector", exhibit: exhibitById(DEFAULT_EXHIBIT) }),
    Inspector: ({ params }): Place => ({ mode: "inspector", exhibit: exhibitById(params.id) }),
    Variants: ({ params }): Place => ({ mode: "variants", exhibit: exhibitById(params.id) }),
    Viewports: ({ params }): Place => ({ mode: "viewports", exhibit: exhibitById(params.id) }),
    Surfaces: ({ params }): Place => ({ mode: "surfaces", exhibit: exhibitById(params.id) }),
    NotFound: (): Place => ({ mode: "inspector", exhibit: undefined })
  })

/** An exhibit as it opens. An address that names none of them has nothing to pick. */
const opened = (exhibit: ExhibitMeta | undefined) => ({
  state: exhibit === undefined ? "" : defaultState(exhibit),
  variants: exhibit === undefined ? {} : defaultVariants(exhibit),
  viewport: exhibit?.defaultViewport ?? "desktop"
})

/** What one frame should show: the exhibit under the controls as they are now. */
export const frameConfig = (
  model: GalleryModel,
  exhibit: ExhibitMeta,
  surface: SurfaceId,
  over: Partial<FrameConfig> = {}
): FrameConfig => ({
  exhibit: exhibit.id,
  surface,
  theme: model.theme,
  cvd: model.cvd,
  reducedMotion: model.reducedMotion,
  showParts: model.showParts,
  matrix: false,
  state: model.state,
  variants: model.variants,
  ...over
})

export const GalleryLogic = Component.define({
  name: "Gallery",
  props: Schema.Struct({ route: GalleryRoute }),
  model: GalleryModel,
  message: GalleryMessage
}).logic({
  init: ($) => ({
    route: $.props.route,
    query: "",
    theme: "light" as const,
    cvd: "none" as const,
    reducedMotion: false,
    showParts: false,
    ...opened(placeOf($.props.route).exhibit)
  }),
  update: {
    // Another way of looking at the same exhibit keeps what was picked for it.
    ChangedRoute: ($, { route }) => {
      const { exhibit } = placeOf(route)
      const same = exhibit === undefined || exhibit.id === placeOf($.model.route).exhibit?.id
      return $.evolve({ route, ...(same ? {} : opened(exhibit)) })
    },
    Searched: ($, { query }) => $.evolve({ query }),
    PickedViewport: ($, { viewport }) => $.evolve({ viewport }),
    PickedTheme: ($, { theme }) => $.evolve({ theme }),
    PickedVision: ($, { cvd }) => $.evolve({ cvd }),
    ToggledMotion: ($) => $.evolve({ reducedMotion: !$.model.reducedMotion }),
    ToggledParts: ($) => $.evolve({ showParts: !$.model.showParts }),
    PickedState: ($, { state }) => $.evolve({ state }),
    PickedVariant: ($, { key, value }) => $.evolve({ variants: { ...$.model.variants, [key]: value } }),
    Synced: ($, { payload }) => {
      const { exhibit } = placeOf($.model.route)
      // A frame can still be answering for the exhibit that was open a moment ago.
      if (exhibit === undefined || exhibit.id !== payload.exhibit) return $.model
      return $.evolve({
        state: resolveState(exhibit, payload.state ?? $.model.state),
        // A frame says only what changed, so the other axes stay as they were picked.
        variants: resolveVariants(exhibit, { ...$.model.variants, ...payload.variants })
      })
    }
  },
  subscriptions: ({ model }) => [
    Router.subscription(GalleryRoute, model.route, (route) => GalleryMessage.ChangedRoute({ route })),
    Subscription.make(
      "sync",
      Stream.unwrap(GalleryBridge.use((bridge) => Effect.succeed(bridge.incomingSync))).pipe(
        Stream.map((payload) => GalleryMessage.Synced({ payload }))
      )
    )
  ]
})
