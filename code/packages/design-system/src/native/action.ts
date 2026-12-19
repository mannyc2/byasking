/** Things you press or type in, as native controls. */
import type { Native } from "@effect/ui-native"
import { Pressable as KitPressable } from "@effect/ui-native/kit/Pressable"
import type { Emphasis, PressableOptions, TextFieldOptions } from "../options/action.ts"
import { layout, opacity, radius, space } from "../tokens.ts"
import { Text } from "./text.ts"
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

export const Pressable = <M>(h: Native.Tags<M>, o: PressableOptions<M>) => {
  const emphasis = o.emphasis ?? "plain"
  const small = o.size === "small"
  const pad = emphasis === "bare" ? space[2] : small ? space[3] : space[4]
  // The 2 px ring takes a pixel from the padding, so nothing moves when it appears.
  const ring = o.pressed === true
  return KitPressable(h, {
    onPress: o.onPress,
    props: {
      disabled: o.disabled ?? false,
      pressedStyle,
      // A small button still takes a full-size touch.
      hitSlop: small
        ? { top: (layout.touchTarget - SMALL_HEIGHT) / 2, bottom: (layout.touchTarget - SMALL_HEIGHT) / 2 }
        : undefined
    }
  })
    .style({
      minHeight: small ? SMALL_HEIGHT : layout.touchTarget,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radius[2],
      opacity: o.disabled === true ? opacity.disabled : 1,
      ...emphasisLook[emphasis].view,
      borderWidth: ring ? 2 : 1,
      paddingHorizontal: ring ? pad - 1 : pad,
      ...(ring ? { borderColor: color.text } : {})
    })
    .props({
      role: "button",
      accessible: true,
      accessibilityLabel: o.label,
      accessibilityState: { disabled: o.disabled ?? false, selected: o.pressed }
    })
    .children(
      h.text
        .style({
          ...textStyle[small ? "small" : "label"],
          fontWeight: textStyle.label.fontWeight,
          color: emphasisLook[emphasis].text
        })
        .prop("numberOfLines", 1)
        .children(o.label)
    )
}

export const TextField = <M>(h: Native.Tags<M>, o: TextFieldOptions<M>) =>
  h.view
    .key(o.key)
    .style({ gap: space[2] })
    .children(
      // The input carries the name, so VoiceOver doesn't stop on the label too.
      o.hideLabel !== true && Text(h, { role: "label" }).prop("accessible", false).children(o.label),
      h.input
        .value(o.value)
        .placeholder(o.placeholder)
        .on("input", ({ value }) => o.onUpdate(value))
        .props({ accessibilityLabel: o.label, placeholderTextColor: color.textMuted })
        .style({
          ...textStyle.body,
          // A line height shifts the caret inside a single-line field on iOS.
          lineHeight: undefined,
          color: color.text,
          minHeight: layout.touchTarget,
          paddingHorizontal: space[3],
          backgroundColor: color.surface,
          borderWidth: 1,
          borderColor: color.lineStrong,
          borderRadius: radius[2]
        })
    )
