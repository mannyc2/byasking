import type { Native } from "@effect/ui-native"
import { glyph } from "@tutor/design-system/native/icon"
import { color, soft } from "@tutor/design-system/native/theme"
import type { TileOptions } from "./tile.logic.ts"

const looks = {
  tint: { fill: soft.fill, icon: soft.text },
  quiet: { fill: color.sunken, icon: color.textQuiet },
  solid: { fill: color.action, icon: color.onAction }
} as const

const sizes = { regular: [44, 12], large: [64, 18] } as const

export const Tile = <M>(h: Native.Tags<M>, { icon, size = "regular", tone = "tint" }: TileOptions) => {
  const [side, corner] = sizes[size]
  const look = looks[tone]
  return h.view
    .props({ accessibilityElementsHidden: true })
    .style({
      flexShrink: 0,
      width: side,
      height: side,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: look.fill,
      borderRadius: corner,
      borderCurve: "continuous"
    })
    .children(glyph(h, icon, look.icon, size === "large" ? "title" : "body"))
}
