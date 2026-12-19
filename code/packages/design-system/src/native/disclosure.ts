import type { Native } from "@effect/ui-native"
import { Pressable as KitPressable } from "@effect/ui-native/kit/Pressable"
import type { DisclosureOptions } from "../options/disclosure.ts"
import { layout, space } from "../tokens.ts"
import { pressedStyle } from "./action.ts"
import { glyph } from "./icon.ts"
import { Text } from "./text.ts"
import { color } from "./theme.ts"

/** Shows more in place. */
export const Disclosure = <M, R = never>(
  h: Native.Tags<M>,
  o: DisclosureOptions<M>,
  content: Native.NoTextInput<M, R>
) =>
  h.view.key(o.key).children(
    KitPressable(h, { onPress: o.onToggle(!o.open), props: { pressedStyle } })
      .props({
        role: "button",
        accessible: true,
        accessibilityLabel: o.label,
        accessibilityState: { expanded: o.open }
      })
      .style({ flexDirection: "row", alignItems: "center", gap: space[2], minHeight: layout.touchTarget })
      .children(
        glyph(h, o.open ? "down" : "forward", color.textMuted, "small"),
        Text(h, { role: "label" }).children(o.label)
      ),
    o.open && h.view.style({ paddingTop: space[1], paddingBottom: space[3] }).children(content)
  )
