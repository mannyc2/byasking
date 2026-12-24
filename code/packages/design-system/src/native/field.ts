/** Fields: a label, the control, and words underneath for help or what went wrong. */
import type { Native } from "@effect/ui-native"
import type { FieldOptions, TextFieldOptions, TextKind } from "../options/action.ts"
import { layout, opacity, radius, space } from "../tokens.ts"
import { glyph } from "./icon.ts"
import { Announce } from "./scroll.ts"
import { Text } from "./text.ts"
import { color, textStyle } from "./theme.ts"

/** The label and the words underneath, around a control that carries the label as its own name. */
export const FieldFrame = <M, R = never>(h: Native.Tags<M>, o: FieldOptions, control: Native.NoTextInput<M, R>) =>
  h.view
    .key(o.key)
    .style({ gap: space[2] })
    .children(
      // The control carries the name, so VoiceOver doesn't stop on the label too.
      o.hideLabel !== true && Text(h, { role: "label" }).prop("accessible", false).children(o.label),
      control,
      o.error !== undefined
        ? h.view
            .style({ flexDirection: "row", gap: space[2] })
            .children(
              glyph(h, "notice", color.text, "small"),
              Text(h, { role: "small" }).children(o.error),
              Announce(h, { key: `${o.key ?? o.label}:error`, text: o.error })
            )
        : o.hint !== undefined && Text(h, { role: "small", tone: "quiet" }).children(o.hint)
    )

/** The box of a control you type in. */
export const inputLook = (o: FieldOptions): Native.TextStyle => ({
  ...textStyle.body,
  // A line height shifts the caret inside a single-line field on iOS.
  lineHeight: undefined,
  color: color.text,
  minHeight: layout.touchTarget,
  paddingHorizontal: space[3],
  backgroundColor: color.surface,
  borderWidth: 1,
  borderColor: o.error === undefined ? color.lineStrong : color.text,
  borderRadius: radius[2],
  opacity: o.disabled === true ? opacity.disabled : 1
})

/** What VoiceOver hears after the name. */
export const inputHint = (o: FieldOptions): string | undefined => o.error ?? o.hint

const keyboards = {
  text: {},
  email: {
    keyboardType: "email-address",
    autoCapitalize: "none",
    autoCorrect: false
  },
  url: { keyboardType: "url", autoCapitalize: "none", autoCorrect: false },
  search: { returnKeyType: "search" }
} as const satisfies Record<TextKind, Native.InputProps>

export const TextField = <M>(h: Native.Tags<M>, o: TextFieldOptions<M>) => {
  const wraps = o.multiline === true || o.grows === true
  // Return starts a new line in a long answer, so only a field that starts as one line sends.
  const onSubmit = o.multiline === true ? undefined : o.onSubmit
  const input = h.input
    .value(o.value)
    .placeholder(o.placeholder)
    .on("input", ({ value }) => o.onUpdate(value))
    .props({
      ...keyboards[o.kind ?? "text"],
      ...(onSubmit === undefined ? {} : { returnKeyType: "send", submitBehavior: "submit" }),
      accessibilityLabel: o.label,
      accessibilityHint: inputHint(o),
      placeholderTextColor: color.textMuted,
      editable: o.disabled !== true,
      multiline: wraps
    })
    .style({
      ...inputLook(o),
      ...(o.multiline === true
        ? {
            minHeight: 94,
            paddingVertical: 10,
            lineHeight: textStyle.body.lineHeight,
            textAlignVertical: "top"
          }
        : o.grows === true
          ? { paddingVertical: 10, lineHeight: textStyle.body.lineHeight }
          : {})
    })
  return FieldFrame(h, o, onSubmit === undefined ? input : input.on("submit", () => onSubmit()))
}
