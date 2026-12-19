/** Things you press, as native controls. */
import type { Native } from "@effect/ui-native"
import { Pressable as KitPressable } from "@effect/ui-native/kit/Pressable"
import type { Emphasis, PressableOptions } from "../options/action.ts"
import { layout, opacity, radius, space } from "../tokens.ts"
import { glyph } from "./icon.ts"
import { color, textStyle } from "./theme.ts"

/** What a press looks like while the finger is down. */
export const pressedStyle: Native.ViewStyle = { opacity: 0.6 }

const emphasisLook = {
  primary: { view: { backgroundColor: color.action, borderColor: color.action }, text: color.onAction },
  danger: { view: { backgroundColor: color.danger, borderColor: color.danger }, text: color.onDanger },
  plain: { view: { borderColor: color.lineStrong }, text: color.text },
  bare: { view: { borderColor: "transparent" }, text: color.textQuiet }
} satisfies Record<Emphasis, { readonly view: Native.ViewStyle; readonly text: Native.Color }>

const SMALL_HEIGHT = 36

/** A button's box and the colour of what's in it. Links that look like buttons use it too. */
export const buttonLook = (
  o: Pick<PressableOptions<unknown>, "emphasis" | "size" | "pressed" | "iconOnly">
): { readonly view: Native.ViewStyle; readonly text: Native.Color } => {
  const emphasis = o.emphasis ?? "plain"
  const small = o.size === "small"
  const height = small ? SMALL_HEIGHT : layout.touchTarget
  const pad = o.iconOnly === true ? 1 : emphasis === "bare" ? space[2] : small ? space[3] : space[4]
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
  const slop = (layout.touchTarget - SMALL_HEIGHT) / 2
  return KitPressable(h, {
    onPress: o.onPress,
    props: {
      disabled: o.disabled ?? false,
      pressedStyle,
      // A small button still takes a full-size touch.
      hitSlop: small
        ? { top: slop, bottom: slop, ...(o.iconOnly === true ? { left: slop, right: slop } : {}) }
        : undefined
    }
  })
    .style({ ...look.view, opacity: o.disabled === true ? opacity.disabled : 1 })
    .props({
      role: "button",
      accessible: true,
      accessibilityLabel: o.label,
      accessibilityState: { disabled: o.disabled ?? false, selected: o.pressed }
    })
    .children(
      o.icon !== undefined && glyph(h, o.icon, look.text, small ? "small" : "label"),
      o.iconOnly !== true &&
        h.text
          .style({
            ...textStyle[small ? "small" : "label"],
            fontWeight: textStyle.label.fontWeight,
            color: look.text
          })
          .prop("numberOfLines", 1)
          .children(o.label)
    )
}
