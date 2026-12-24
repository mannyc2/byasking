/** Things you press, as native controls. */
import type { Native } from "@effect/ui-native"
import type { Emphasis, PressableOptions, PressSize } from "../options/action.ts"
import { layout, opacity, radius, space } from "../tokens.ts"
import { glyph } from "./icon.ts"
import { press } from "./press.ts"
import { color, soft, textStyle } from "./theme.ts"

const emphasisLook = {
  primary: { view: { backgroundColor: color.action, borderColor: color.action }, text: color.onAction },
  danger: { view: { backgroundColor: color.danger, borderColor: color.danger }, text: color.onDanger },
  soft: { view: { backgroundColor: soft.fill, borderColor: soft.fill }, text: soft.text },
  plain: { view: { backgroundColor: color.surface, borderColor: color.line }, text: color.text },
  bare: { view: { borderColor: "transparent" }, text: color.textQuiet }
} satisfies Record<Emphasis, { readonly view: Native.ViewStyle; readonly text: Native.Color }>

const heights = { small: 36, regular: layout.touchTarget, large: 52 } as const satisfies Record<PressSize, number>
const pads = { small: space[3], regular: space[4], large: space[6] } as const satisfies Record<PressSize, number>

/** A button's box and the colour of what's in it. Links that look like buttons use it too. */
export const buttonLook = (
  o: Pick<PressableOptions<unknown>, "emphasis" | "size" | "pressed" | "iconOnly">
): { readonly view: Native.ViewStyle; readonly text: Native.Color } => {
  const emphasis = o.emphasis ?? "plain"
  const size = o.size ?? "regular"
  const height = heights[size]
  const pad = o.iconOnly === true ? 1 : emphasis === "bare" ? space[2] : pads[size]
  // The 2 px ring takes a pixel from the padding, so nothing moves when it appears.
  const ring = o.pressed === true
  return {
    text: emphasisLook[emphasis].text,
    view: {
      flexDirection: "row",
      gap: space[2],
      minHeight: height,
      ...(o.iconOnly === true ? { width: height } : {}),
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radius[2],
      ...emphasisLook[emphasis].view,
      borderWidth: ring ? 2 : 1,
      paddingHorizontal: ring ? pad - 1 : pad,
      ...(ring ? { borderColor: color.text } : {})
    }
  }
}

export const Pressable = <M>(h: Native.Tags<M>, o: PressableOptions<M>) => {
  const small = o.size === "small"
  const look = buttonLook(o)
  const slop = (layout.touchTarget - heights.small) / 2
  const picture = o.icon !== undefined && glyph(h, o.icon, look.text, small ? "small" : "label")
  return press(h, {
    label: o.label,
    onPress: o.onPress,
    disabled: o.disabled ?? false,
    state: { selected: o.pressed },
    // A small button still takes a full-size touch.
    hitSlop: small
      ? { top: slop, bottom: slop, ...(o.iconOnly === true ? { left: slop, right: slop } : {}) }
      : undefined
  })
    .style({ ...look.view, opacity: o.disabled === true ? opacity.disabled : 1 })
    .children(
      o.iconAfter !== true && picture,
      o.iconOnly !== true &&
        h.text
          .style({
            ...textStyle[small ? "small" : "label"],
            fontWeight: textStyle.label.fontWeight,
            color: look.text
          })
          .prop("numberOfLines", 1)
          .children(o.label),
      o.iconAfter === true && picture
    )
}
