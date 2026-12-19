import { Schema } from "effect"
import { Route } from "effect/ui"
import type { GalleryMode } from "./surfaces.ts"

const params = { id: Schema.String.check(Schema.isPattern(/^[a-z0-9][a-z0-9-]{0,63}$/)) }

/** One page per way of looking at an exhibit, so each can be linked to. */
export const GalleryRoute = Route.union({
  Home: Route.make("/"),
  Inspector: Route.make("/exhibit/:id", { params }),
  Variants: Route.make("/variants/:id", { params }),
  Viewports: Route.make("/viewports/:id", { params }),
  Surfaces: Route.make("/surfaces/:id", { params }),
  NotFound: Route.make("/*")
})
export type GalleryRoute = typeof GalleryRoute.Type

export const hrefFor = (mode: GalleryMode, id: string): string => {
  const to = { params: { id } }
  switch (mode) {
    case "inspector":
      return GalleryRoute.Inspector.href(to)
    case "variants":
      return GalleryRoute.Variants.href(to)
    case "viewports":
      return GalleryRoute.Viewports.href(to)
    case "surfaces":
      return GalleryRoute.Surfaces.href(to)
  }
}
