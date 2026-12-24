import type { Native } from "@effect/ui-native"
import { Modal } from "@effect/ui-native/kit/Modal"
import { Pressable as KitPressable } from "@effect/ui-native/kit/Pressable"
import { SafeArea } from "@effect/ui-native/kit/SafeArea"
import { menuName, type MenuOptions } from "../options/menu.ts"
import { layout, radius, space } from "../tokens.ts"
import { Pressable } from "./action.ts"
import { glyph } from "./icon.ts"
import { press } from "./press.ts"
import { Text } from "./text.ts"
import { color, kitHelper } from "./theme.ts"

/** Things to do, on a card at the foot of the screen. The system's own menu needs a Swift module. */
export const Menu = <M, V extends string>(h: Native.Tags<M>, o: MenuOptions<M, V>) => {
  const close = o.onToggle(false)
  const { emphasis = "plain", icon, label } = o.trigger ?? {}
  const button =
    label === undefined
      ? { label: o.label, icon: icon ?? "more", iconOnly: true, emphasis }
      : { label, icon: "down" as const, iconAfter: true, emphasis }
  const card = h.view
    .props({ accessibilityViewIsModal: true })
    .style({
      margin: space[3],
      padding: space[4],
      borderRadius: radius[3],
      backgroundColor: color.surface
    })
    .children(
      Text(h, { role: "small", tone: "muted" }).prop("role", "heading").children(o.label),
      o.items.map(({ detail, icon: symbol, label: name, picked, value }) =>
        press(h, { label: name, hint: detail, onPress: o.onPick(value), state: { selected: picked === true } })
          .key(value)
          .style({
            minHeight: layout.touchTarget + space[1],
            flexDirection: "row",
            alignItems: "center",
            gap: space[3],
            paddingVertical: space[2],
            borderBottomWidth: 1,
            borderBottomColor: color.line
          })
          .children(
            symbol !== undefined && glyph(h, symbol, color.textQuiet),
            h.view
              .style({ flexShrink: 1, flexGrow: 1 })
              .children(
                Text(h).children(name),
                detail !== undefined && Text(h, { role: "small", tone: "quiet" }).children(detail)
              ),
            picked === true && glyph(h, "check", color.action)
          )
      ),
      h.view.style({ marginTop: space[4] }).children(Pressable(h, { label: "Cancel", onPress: close }))
    )
  return h.view.key(o.key).children(
    Pressable(h, { ...button, size: "small", onPress: o.onToggle(true) }).prop("accessibilityLabel", menuName(o)),
    o.open &&
      Modal(kitHelper(h), {
        onRequestClose: close,
        transparent: true,
        animationType: "fade"
      }).children(
        h.view
          .style({
            flexGrow: 1,
            justifyContent: "flex-end",
            backgroundColor: color.scrim
          })
          .children(
            // VoiceOver has Cancel, so it skips this.
            KitPressable(h, { onPress: close }).prop("accessibilityElementsHidden", true).style({
              position: "absolute",
              top: 0,
              right: 0,
              bottom: 0,
              left: 0
            }),
            SafeArea(kitHelper(h)).children(card)
          )
      )
  )
}
