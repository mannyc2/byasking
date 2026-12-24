import type { Native } from "@effect/ui-native"
import { color, hue, soft, textStyle } from "@tutor/design-system/native/theme"
import { Icon } from "@tutor/design-system/native"
import { badgeIcon, type BadgeOptions, type BadgeTone } from "./badge.logic.ts"

/** The learner's own is dashed and never filled (decision 23). */
const looks: Record<BadgeTone, { readonly text: Native.Color; readonly box: Native.ViewStyle }> = {
  neutral: { text: color.textQuiet, box: { backgroundColor: color.sunken } },
  due: { text: hue.attention.text, box: { backgroundColor: hue.attention.fill } },
  done: { text: hue.agree.text, box: { backgroundColor: hue.agree.fill } },
  action: { text: soft.text, box: { backgroundColor: soft.fill } },
  own: { text: hue.own.text, box: { borderWidth: 1.5, borderStyle: "dashed", borderColor: hue.own.line } }
}

export const Badge = <M>(h: Native.Tags<M>, o: BadgeOptions) => {
  const icon = badgeIcon(o)
  const { box, text } = looks[o.tone ?? "neutral"]
  return h.view
    .style({
      flexShrink: 0,
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "flex-start",
      gap: 5,
      minHeight: 26,
      paddingHorizontal: 10,
      borderRadius: 13,
      ...box
    })
    .children(
      icon !== undefined && Icon(h, { name: icon, role: "small" }),
      h.text
        .style({ ...textStyle.small, fontWeight: "600", fontVariant: ["tabular-nums"], color: text })
        .children(o.label)
    )
}
