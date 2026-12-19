import type { Html } from "effect/ui/html"
import { type SkeletonOptions, skeletonLines } from "../options/skeleton.ts"

/** Holds the space of something that is loading. */
export const Skeleton = <M>(h: Html.H<M>, o: SkeletonOptions = {}) => {
  const root = h.span.class("p-skeleton").attr("aria-hidden", "true")
  if (o.height !== undefined) return root.attr("data-block", "").style({ height: `${o.height}px` })
  return root.children(
    skeletonLines(o).map((line, i) =>
      h.span.key(`line-${i}`).style({ width: line.width, height: `${line.height}px`, "--bar": `${line.bar}px` })
    )
  )
}
