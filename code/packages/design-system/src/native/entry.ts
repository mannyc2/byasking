/** Fields for one kind of value each. Dates, times, files, sliders and long menus wait for the system's own controls. */
import type { Native } from "@effect/ui-native"
import { Redacted } from "effect"
import { type CodeFieldOptions, codeCharacters, type SecretFieldOptions } from "../options/entry.ts"
import { space } from "../tokens.ts"
import { Pressable } from "./action.ts"
import { FieldFrame, inputHint, inputLook } from "./field.ts"
import { Text } from "./text.ts"
import { color, textStyle } from "./theme.ts"

/** A key or password, never shown back. */
export const SecretField = <M>(h: Native.Tags<M>, o: SecretFieldOptions<M>) =>
  FieldFrame(
    h,
    o,
    o.saved !== undefined
      ? h.view
          .style({ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space[3] })
          .children(
            Text(h)
              .prop("accessibilityLabel", `${o.label}, ends in ${o.saved.ending.split("").join(" ")}`)
              .children("Ends in ", h.text.style(textStyle.code).children(o.saved.ending)),
            Pressable(h, { label: "Replace", size: "small", disabled: o.disabled ?? false, onPress: o.saved.onReplace })
          )
      : h.input
          .value(Redacted.value(o.value))
          .placeholder(o.placeholder)
          .on("input", ({ value }) => o.onUpdate(Redacted.make(value)))
          .props({
            secureTextEntry: true,
            autoCapitalize: "none",
            autoCorrect: false,
            accessibilityLabel: o.label,
            accessibilityHint: inputHint(o),
            placeholderTextColor: color.textMuted,
            editable: o.disabled !== true
          })
          .style({ ...inputLook(o), fontFamily: textStyle.code.fontFamily })
  )

/** A short code, in one wide-set field: iOS pastes and deletes across it as one value. */
export const CodeField = <M>(h: Native.Tags<M>, o: CodeFieldOptions<M>) =>
  FieldFrame(
    h,
    o,
    h.input
      .value(o.value)
      // The same characters the web's boxes take, so a pasted "ab-12 cd" becomes "AB12CD".
      .on("input", ({ value }) => o.onUpdate(codeCharacters(value, o.length)))
      .props({
        maxLength: o.length,
        keyboardType: "ascii-capable",
        autoCapitalize: "characters",
        autoCorrect: false,
        accessibilityLabel: o.label,
        accessibilityHint: inputHint(o),
        editable: o.disabled !== true
      })
      .style({
        ...inputLook(o),
        fontFamily: textStyle.code.fontFamily,
        fontSize: 20,
        letterSpacing: 8,
        textAlign: "center"
      })
  )
