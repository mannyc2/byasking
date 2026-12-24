import type { Native } from "@effect/ui-native"
import { Icon } from "@tutor/design-system/native"
import { color, ink, textStyle } from "@tutor/design-system/native/theme"
import { strokes } from "@tutor/design-system/native/stroke"
import { type LevelRingOptions, onCircle, type RingPart, ringParts, ringWords } from "./level-ring.logic.ts"

/** Points across, how thick the ring is, and the number's size. */
const sizes = { small: [34, 3.5, 13], regular: [44, 4, 16], large: [96, 8, 40] } as const

/** Short straight pieces that follow each fifth of the circle. */
const PIECES = 8

const spots = ({ from, to }: RingPart, side: number, thickness: number) =>
  Array.from({ length: PIECES + 1 }, (_, i) => {
    const [left, top] = onCircle(side / 2, (side - thickness) / 2 - 1, from + ((to - from) * i) / PIECES)
    return { left, top }
  })

export const LevelRing = <M>(h: Native.Tags<M>, o: LevelRingOptions) => {
  const [side, thickness, fontSize] = sizes[o.size ?? "regular"]
  return h.view
    .props({ accessible: true, role: "img", accessibilityLabel: ringWords(o) })
    .style({ flexShrink: 0, width: side, height: side, alignItems: "center", justifyContent: "center" })
    .children(
      ringParts(o).map((part) =>
        h.view
          .key(part.key)
          .style({
            position: "absolute",
            left: 0,
            top: 0,
            width: side,
            height: side,
            opacity: part.target && !part.filled ? 0.42 : 1
          })
          .children(
            strokes(h, spots(part, side, thickness), {
              thickness,
              color: part.filled || part.target ? color.action : ink.empty
            })
          )
      ),
      o.locked === true
        ? Icon(h, { name: "lock", role: "small", tone: "muted" })
        : h.text
            .style({
              ...textStyle.label,
              fontSize,
              lineHeight: undefined,
              fontWeight: "700",
              fontVariant: ["tabular-nums"],
              color: color.text
            })
            .children(String(o.level))
    )
}
