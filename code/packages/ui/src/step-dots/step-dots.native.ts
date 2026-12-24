import type { Native } from "@effect/ui-native"
import { press } from "@tutor/design-system/native/press"
import { color } from "@tutor/design-system/native/theme"
import { layout, space } from "@tutor/design-system/tokens"
import { stepDots, type StepDotsOptions } from "./step-dots.logic.ts"

const height = { past: 6, current: 8, later: 6 }
const look = {
  past: { backgroundColor: color.action, opacity: 0.45 },
  current: { backgroundColor: color.action },
  later: { backgroundColor: color.lineStrong, opacity: 0.45 }
}

/** The bars share the width, so each is as easy to press as the count allows. */
export const StepDots = <M>(h: Native.Tags<M>, o: StepDotsOptions<M>) =>
  h.view
    .props({ role: "list", accessibilityLabel: o.label })
    .style({
      flexDirection: "row",
      gap: 4,
      width: "100%",
      marginVertical: -space[2]
    })
    .children(
      stepDots(o).map(({ label, state }, i) =>
        press(h, { label, onPress: o.onStep(i), state: { selected: state === "current" } })
          .key(label)
          .style({
            flexGrow: 1,
            flexShrink: 1,
            flexBasis: 0,
            height: layout.touchTarget,
            justifyContent: "center"
          })
          .children(
            h.view.style({
              height: height[state],
              borderRadius: height[state] / 2,
              ...look[state]
            })
          )
      )
    )
