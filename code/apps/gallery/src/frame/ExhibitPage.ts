import { Schema, Struct } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import type { Exhibit } from "../core/exhibit.ts"
import { FrameConfig, SyncChange } from "../core/protocol.ts"
import { SurfaceView, VariantSheet } from "./SurfaceView.ts"

const config = FrameConfig.fields

/** An exhibit as a component, so that `Component.lazy` can load one by itself. */
export const ExhibitPage = (exhibit: Exhibit) =>
  Html.component({
    name: "ExhibitPage",
    props: Schema.Struct({
      ...Struct.pick(config, ["surface", "theme", "state", "variants", "matrix"]),
      here: Schema.String
    }),
    model: Schema.Struct({}),
    message: UiSchema.TaggedEnum({ Pressed: { change: SyncChange } }),
    events: UiSchema.TaggedEnum({ Changed: { change: SyncChange } })
  }).make({
    init: () => ({}),
    update: { Pressed: ($, { change }) => $.emit({ _tag: "Changed", change }) },
    view: (h) => {
      const { matrix, ...shown } = h.props
      const ctx = {
        ...shown,
        instance: "frame",
        onSync: (change: SyncChange) => ({ _tag: "Pressed" as const, change })
      }
      if (!matrix || exhibit.coversPage === true) return SurfaceView(h, exhibit, ctx)
      return h.div.class("g-web").children(exhibit.renderMatrix?.(h, ctx) ?? VariantSheet(h, exhibit, ctx))
    }
  })
