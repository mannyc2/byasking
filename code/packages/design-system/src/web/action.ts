/** Things you press, with their behaviour from effect/ui's kit. */
import type { Html } from "effect/ui/html"
import { Button as KitButton } from "effect/ui/kit"
import type { PressableOptions } from "../options/action.ts"
import { glyph } from "./icon.ts"

/** A button, built on the kit Button (keyboard, disabled, focus). `type` is the form's, which only the web has. */
export const Pressable = <M>(h: Html.H<M>, o: PressableOptions<M> & { readonly type?: "button" | "submit" }) =>
  KitButton(h, {
    ...(o.onPress !== undefined ? { onPress: o.onPress } : {}),
    props: { disabled: o.disabled ?? false, type: o.type ?? "button", focusableWhenDisabled: true }
  })
    .class("p-press")
    .attr("data-emphasis", o.emphasis ?? "plain")
    .attr("data-size", o.size === "regular" ? undefined : o.size)
    .attr("data-icon-only", o.iconOnly === true ? "" : undefined)
    .attr("data-pressed", o.pressed === true ? "" : undefined)
    .attr("aria-pressed", o.pressed === undefined ? undefined : o.pressed ? "true" : "false")
    .attr("aria-label", o.iconOnly === true ? o.label : undefined)
    .attr("title", o.iconOnly === true ? o.label : undefined)
    .children(
      o.icon !== undefined && o.iconAfter !== true && glyph(h, o.icon),
      o.iconOnly !== true && o.label,
      o.icon !== undefined && o.iconAfter === true && glyph(h, o.icon)
    )
