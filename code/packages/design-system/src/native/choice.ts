import type { Native } from "@effect/ui-native"
import { Pressable as KitPressable } from "@effect/ui-native/kit/Pressable"
import { Segmented } from "@effect/ui-native/kit/Segmented"
import { Switch as KitSwitch } from "@effect/ui-native/kit/Switch"
import type { CheckboxOptions, Choice, ChoiceGroupOptions, SwitchOptions } from "../options/choice.ts"
import { layout, opacity, radius, space } from "../tokens.ts"
import { FieldFrame } from "./field.ts"
import { glyph } from "./icon.ts"
import { Text } from "./text.ts"
import { color, kitHelper, pressedStyle } from "./theme.ts"

/** A label and what it means, as one thing to VoiceOver, which hears both from the control. */
const words = <M>(
  h: Native.Tags<M>,
  o: { readonly label: string; readonly detail?: string },
  label: "label" | "body"
) =>
  h.view
    .style({ flexShrink: 1, gap: 2 })
    .children(
      Text(h, { role: label }).children(o.label),
      o.detail !== undefined && Text(h, { role: "small", tone: "quiet" }).children(o.detail)
    )

const ChoiceRow = <M, V extends string>(h: Native.Tags<M>, o: ChoiceGroupOptions<M, V>, choice: Choice<V>) => {
  const picked = choice.value === o.value
  const disabled = o.disabled === true || choice.disabled === true
  return KitPressable(h, { onPress: o.onPick(choice.value), props: { disabled, pressedStyle } })
    .key(choice.value)
    .props({
      role: "radio",
      accessible: true,
      accessibilityLabel: choice.label,
      accessibilityHint: choice.detail,
      accessibilityState: { checked: picked, disabled }
    })
    .style({
      minHeight: layout.touchTarget,
      justifyContent: "center",
      backgroundColor: color.surface,
      borderRadius: radius[2],
      borderWidth: picked ? 2 : 1,
      borderColor: picked ? color.text : color.lineStrong,
      // The 2 px ring takes a pixel from the padding, so nothing moves when it appears.
      paddingHorizontal: picked ? space[4] - 1 : space[4],
      paddingVertical: picked ? 9 : 10,
      opacity: disabled ? opacity.disabled : 1
    })
    .children(words(h, choice, "label"))
}

/**
 * One of a few. `segmented` is the system's own control, so the system draws
 * which one is picked. It can't show one segment as unavailable, so a group
 * with one is drawn as rows instead.
 */
export const ChoiceGroup = <M, V extends string>(h: Native.Tags<M>, o: ChoiceGroupOptions<M, V>) =>
  FieldFrame(
    h,
    o,
    o.layout === "segmented" && o.choices.every((choice) => choice.disabled !== true)
      ? Segmented(kitHelper(h), {
          props: {
            segments: o.choices.map(({ label }) => label),
            selected: o.choices.findIndex(({ value }) => value === o.value),
            disabled: o.disabled ?? false
          },
          onChange: ({ index }) => {
            const picked = o.choices[index]
            return picked === undefined || picked.disabled === true ? undefined : o.onPick(picked.value)
          }
        }).prop("accessibilityLabel", o.label)
      : h.view
          .props({ role: "radiogroup", accessibilityLabel: o.label })
          .style({ gap: space[2] })
          .children(o.choices.map((choice) => ChoiceRow(h, o, choice)))
  )

/** On or off at once, with the system's own switch in ink. */
export const Switch = <M>(h: Native.Tags<M>, o: SwitchOptions<M>) =>
  h.view
    .style({
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: space[6],
      minHeight: layout.touchTarget,
      opacity: o.disabled === true ? opacity.disabled : 1
    })
    .children(
      words(h, o, "body").prop("accessibilityElementsHidden", true),
      KitSwitch(kitHelper(h), {
        props: {
          checked: o.checked,
          disabled: o.disabled ?? false,
          // The system's white thumb all but vanishes on the light ink track of the dark theme.
          thumbColor: color.surface,
          trackColor: { false: color.lineStrong, true: color.action },
          iosBackgroundColor: color.lineStrong
        },
        onToggle: ({ checked }) => o.onToggle(checked)
      })
        .style({ alignSelf: "center" })
        .props({ accessibilityLabel: o.label, accessibilityHint: o.detail })
    )

/** Agreeing to something that is saved with the rest of a form. iOS has no checkbox of its own, so this is ours. */
export const Checkbox = <M>(h: Native.Tags<M>, o: CheckboxOptions<M>) =>
  KitPressable(h, { onPress: o.onToggle(!o.checked), props: { disabled: o.disabled ?? false, pressedStyle } })
    .key(o.key)
    .props({
      role: "checkbox",
      accessible: true,
      accessibilityLabel: o.label,
      accessibilityHint: o.detail,
      accessibilityState: { checked: o.checked, disabled: o.disabled ?? false }
    })
    .style({
      flexDirection: "row",
      gap: space[3],
      minHeight: layout.touchTarget,
      paddingVertical: 10,
      opacity: o.disabled === true ? opacity.disabled : 1
    })
    .children(
      h.view
        .style({
          width: 20,
          height: 20,
          marginTop: 2,
          alignItems: "center",
          justifyContent: "center",
          borderWidth: 1,
          borderColor: o.checked ? color.action : color.lineStrong,
          borderRadius: radius[1],
          backgroundColor: o.checked ? color.action : color.surface
        })
        .children(o.checked && glyph(h, "check", color.onAction, "small")),
      words(h, o, "body")
    )
