import type { Native } from "@effect/ui-native"
import { Pressable as KitPressable } from "@effect/ui-native/kit/Pressable"
import { color, pressedStyle } from "@tutor/design-system/native/theme"
import { layout } from "@tutor/design-system/tokens"
import { stepDots, type StepDotsOptions } from "./step-dots.logic.ts"

const sizes = { past: 10, current: 14, later: 10 }

/** The dots share the width, so each is as easy to press as the count allows. */
export const StepDots = <M>(h: Native.Tags<M>, o: StepDotsOptions<M>) => {
  const half = `${50 / Math.max(1, o.count)}%` as const
  return h.view
    .props({ role: "list", accessibilityLabel: o.label })
    .style({ flexDirection: "row", alignSelf: "center", width: "100%", maxWidth: 360 })
    .children(
      h.view.style({
        position: "absolute",
        left: half,
        right: half,
        top: layout.touchTarget / 2 - 1,
        height: 1.5,
        backgroundColor: color.lineStrong
      }),
      stepDots(o).map(({ label, state }, i) =>
        KitPressable(h, { onPress: o.onStep(i), props: { pressedStyle } })
          .key(label)
          .props({
            role: "button",
            accessible: true,
            accessibilityLabel: label,
            accessibilityState: { selected: state === "current" }
          })
          .style({
            flexGrow: 1,
            flexShrink: 1,
            flexBasis: 0,
            height: layout.touchTarget,
            alignItems: "center",
            justifyContent: "center"
          })
          .children(
            h.view.style({
              width: sizes[state],
              height: sizes[state],
              borderRadius: sizes[state] / 2,
              borderWidth: 1.5,
              borderColor: state === "later" ? color.lineStrong : color.action,
              backgroundColor: state === "later" ? color.surface : color.action
            })
          )
      )
    )
}
