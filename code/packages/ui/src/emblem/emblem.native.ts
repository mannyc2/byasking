import type { Native } from "@effect/ui-native"
import { pigments } from "@tutor/design-system/tokens"
import { emblemOf, type EmblemOptions, type EmblemShape, type EmblemSize, figures } from "./emblem.logic.ts"

/** Points across, and how round its corners are. */
const sizes: Record<Exclude<EmblemSize, "cover">, readonly [side: number, corner: number]> = {
  small: [28, 8],
  regular: [48, 12],
  large: [88, 20]
}

const COVER = 96

/** One shape on a square of `side` points. An outline is drawn inside its box, as a border is. */
const Shape = <M>(
  h: Native.Tags<M>,
  { at, kind, line, tone, turn }: EmblemShape,
  colours: Readonly<Record<EmblemShape["tone"], Native.Color>>,
  side: number
) => {
  const [left, top, width, height] = [at[0], at[1], at[2], at[3]].map((part) => (part * side) / 100) as [
    number,
    number,
    number,
    number
  ]
  return h.view.style({
    position: "absolute",
    left,
    top,
    width,
    height,
    ...(line === undefined
      ? { backgroundColor: colours[tone] }
      : { borderWidth: (line * side) / 100, borderColor: colours[tone] }),
    ...(kind === "disc" ? { borderRadius: width / 2 } : {}),
    ...(turn === undefined ? {} : { transform: [{ rotate: `${turn}deg` as const }] })
  })
}

/** A course's cover. The title is always beside it, so VoiceOver skips it. */
export const Emblem = <M>(h: Native.Tags<M>, { size = "regular", title }: EmblemOptions) => {
  const { figure, pigment } = emblemOf(title)
  const colours = pigments[pigment]
  const cover = size === "cover"
  const [side, corner] = cover ? [COVER * 1.8, 0] : sizes[size]
  const drawn = figures[figure].map((shape, i) => Shape(h, shape, colours, side).key(`shape-${i}`))
  return h.view
    .props({ accessibilityElementsHidden: true })
    .style({
      flexShrink: 0,
      overflow: "hidden",
      backgroundColor: colours.field,
      ...(cover
        ? { width: "100%", height: COVER }
        : { width: side, height: side, borderRadius: corner, borderCurve: "continuous" })
    })
    .children(
      // Filling a wide box, the figure is larger than it and runs off its edges, as it does on a book.
      cover
        ? h.view
            .style({ position: "absolute", top: -0.4 * COVER, right: -0.04 * side, width: side, height: side })
            .children(drawn)
        : drawn
    )
}
