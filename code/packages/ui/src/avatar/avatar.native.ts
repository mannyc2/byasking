import type { Native } from "@effect/ui-native"
import { color, textStyle } from "@tutor/design-system/native/theme"
import { type AvatarOptions, initials } from "./avatar.logic.ts"

const sizes = { small: [28, 12], regular: [36, 14], large: [64, 24] } as const

export const Avatar = <M>(h: Native.Tags<M>, { name, size = "regular" }: AvatarOptions) => {
  const [side, fontSize] = sizes[size]
  return h.view
    .props({ accessibilityElementsHidden: true })
    .style({
      flexShrink: 0,
      width: side,
      height: side,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: color.inverse,
      borderRadius: side / 2
    })
    .children(
      h.text
        .style({ ...textStyle.label, fontSize, lineHeight: undefined, fontWeight: "700", color: color.onInverse })
        .children(initials(name))
    )
}
