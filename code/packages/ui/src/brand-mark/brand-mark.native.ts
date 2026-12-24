import type { Native } from "@effect/ui-native"
import { color } from "@tutor/design-system/native/theme"

/** The web draws it on a square of 28. */
const GRID = 28

/** The app's mark: the Meno's figure, a square and the one on its diagonal. Its filled corner is two borders meeting. */
export const BrandMark = <M>(h: Native.Tags<M>, { size = "regular" }: { readonly size?: "regular" | "large" } = {}) => {
  const side = size === "large" ? 64 : 28
  const at = (units: number) => (units * side) / GRID
  return h.view
    .props({ accessibilityElementsHidden: true })
    .style({
      flexShrink: 0,
      width: side,
      height: side,
      backgroundColor: color.action,
      borderRadius: at(8),
      borderCurve: "continuous"
    })
    .children(
      h.view.style({
        position: "absolute",
        top: at(8),
        left: at(8),
        width: at(12),
        height: at(12),
        borderWidth: at(2),
        borderColor: color.onAction,
        transform: [{ rotate: "45deg" }]
      }),
      h.view.style({
        position: "absolute",
        top: at(6.2),
        left: at(6.2),
        width: 0,
        height: 0,
        borderLeftWidth: at(7.8),
        borderLeftColor: "transparent",
        borderBottomWidth: at(7.8),
        borderBottomColor: color.onAction
      })
    )
}
