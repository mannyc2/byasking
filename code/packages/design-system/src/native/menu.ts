import type { Native } from "@effect/ui-native"
import { Modal } from "@effect/ui-native/kit/Modal"
import { Pressable as KitPressable } from "@effect/ui-native/kit/Pressable"
import { SafeArea } from "@effect/ui-native/kit/SafeArea"
import type { MenuOptions } from "../options/menu.ts"
import { layout, radius, space } from "../tokens.ts"
import { Pressable } from "./action.ts"
import { Text } from "./text.ts"
import { color, kitHelper, pressedStyle } from "./theme.ts"

/** Things to do, on a card at the foot of the screen. The system's own menu needs a Swift module. */
export const Menu = <M, V extends string>(h: Native.Tags<M>, o: MenuOptions<M, V>) => {
  const close = o.onToggle(false)
  const card = h.view
    .props({ accessibilityViewIsModal: true })
    .style({ margin: space[3], padding: space[4], borderRadius: radius[3], backgroundColor: color.surface })
    .children(
      Text(h, { role: "small", tone: "muted" }).prop("role", "heading").children(o.label),
      o.items.map(({ label, value }) =>
        KitPressable(h, { onPress: o.onPick(value), props: { pressedStyle } })
          .key(value)
          .props({ role: "button", accessible: true, accessibilityLabel: label })
          .style({
            minHeight: layout.touchTarget + space[1],
            justifyContent: "center",
            borderBottomWidth: 1,
            borderBottomColor: color.line
          })
          .children(Text(h).children(label))
      ),
      h.view.style({ marginTop: space[4] }).children(Pressable(h, { label: "Cancel", onPress: close }))
    )
  return h.view.key(o.key).children(
    Pressable(h, { label: o.label, icon: "more", iconOnly: true, size: "small", onPress: o.onToggle(true) }),
    o.open &&
      Modal(kitHelper(h), { onRequestClose: close, transparent: true, animationType: "fade" }).children(
        h.view.style({ flexGrow: 1, justifyContent: "flex-end", backgroundColor: color.scrim }).children(
          // VoiceOver has Cancel, so it skips this.
          KitPressable(h, { onPress: close })
            .prop("accessibilityElementsHidden", true)
            .style({ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }),
          SafeArea(kitHelper(h)).children(card)
        )
      )
  )
}
