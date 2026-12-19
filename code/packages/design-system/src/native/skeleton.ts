import type { Native } from "@effect/ui-native"
import { type SkeletonOptions, skeletonLines } from "../options/skeleton.ts"
import { radius } from "../tokens.ts"
import { ink } from "./theme.ts"

/** Holds the space of something that is loading. */
export const Skeleton = <M>(h: Native.Tags<M>, o: SkeletonOptions = {}) => {
  const root = h.view.prop("accessibilityElementsHidden", true)
  if (o.height !== undefined) {
    return root.style({ height: o.height, borderRadius: radius[2], backgroundColor: ink.empty })
  }
  return root.children(
    skeletonLines(o).map((line, i) =>
      h.view
        .key(`line-${i}`)
        .style({ width: line.width, height: line.height, justifyContent: "center" })
        .children(h.view.style({ height: line.bar, borderRadius: 2, backgroundColor: ink.empty }))
    )
  )
}
