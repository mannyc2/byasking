/** What opens over the screen, in the system's own windows. */
import type { Native } from "@effect/ui-native"
import { Modal } from "@effect/ui-native/kit/Modal"
import { Pressable as KitPressable } from "@effect/ui-native/kit/Pressable"
import { SafeArea } from "@effect/ui-native/kit/SafeArea"
import type { DialogOptions, PeekOptions, SheetOptions } from "../options/overlay.ts"
import { layout, radius, space } from "../tokens.ts"
import { Pressable } from "./action.ts"
import { Text } from "./text.ts"
import { color, kitHelper, pressedStyle } from "./theme.ts"

/**
 * Asks before going on. The system's alert holds only words, and these list
 * what would be lost, so it's a card of ours in a window of the system's.
 */
export const Dialog = <M, R = never>(
  h: Native.Tags<M>,
  o: DialogOptions<M>,
  content: Native.NoTextInput<M, R>,
  actions: ReadonlyArray<Native.NoTextInput<M, R>>
) =>
  h.view.key(o.key).children(
    o.open &&
      Modal(kitHelper(h), {
        // Android's Back asks too: while locked, answering with nothing keeps it open.
        onRequestClose: o.locked === true ? (): M | undefined => undefined : o.onClose,
        transparent: true,
        animationType: "fade"
      }).children(
        h.view
          .style({ flexGrow: 1, justifyContent: "center", padding: space[6], backgroundColor: color.scrim })
          .children(
            h.view
              .props({ accessibilityViewIsModal: true })
              .style({ gap: space[3], padding: space[6], borderRadius: radius[3], backgroundColor: color.surface })
              .children(
                Text(h, { role: "subheading" }).prop("role", "heading").children(o.title),
                o.description !== undefined && Text(h, { tone: "quiet" }).children(o.description),
                content,
                h.view.style({ flexDirection: "row", flexWrap: "wrap", gap: space[3], marginTop: space[3] }).children(
                  // Side by side while they fit, and a line each when one is long.
                  o.cancel !== undefined &&
                    h.view.key("cancel").style({ flexGrow: 1 }).children(Pressable(h, o.cancel)),
                  actions.map((action, i) => h.view.key(`action-${i}`).style({ flexGrow: 1 }).children(action))
                )
              )
          )
      )
  )

/** More, in the system's sheet. It has one height until a Swift module gives it the system's two. */
export const Sheet = <M, R = never>(h: Native.Tags<M>, o: SheetOptions<M>, content: Native.NoTextInput<M, R>) =>
  h.view.key(o.key).children(
    o.open &&
      Modal(kitHelper(h), {
        onRequestClose: o.onClose,
        presentationStyle: "pageSheet",
        animationType: "slide",
        allowSwipeDismissal: true
      }).children(
        h.view.style({ flexGrow: 1, flexShrink: 1, backgroundColor: color.surface }).children(
          h.view
            .style({
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: space[3],
              paddingTop: space[3],
              paddingBottom: space[2],
              paddingLeft: space[5],
              paddingRight: space[3]
            })
            .children(
              Text(h, { role: "subheading" }).prop("role", "heading").style({ flexShrink: 1 }).children(o.title),
              Pressable(h, { label: "Close", icon: "close", iconOnly: true, emphasis: "bare", onPress: o.onClose })
            ),
          h.scroll
            .style({ flexGrow: 1, flexShrink: 1 })
            .children(
              SafeArea(kitHelper(h)).children(
                h.view.style({ paddingHorizontal: space[5], paddingBottom: space[6] }).children(content)
              )
            )
        )
      )
  )

/** A closer look. A phone has no room beside the words, so it opens as a sheet. */
export const Peek = <M, R = never>(h: Native.Tags<M>, o: PeekOptions<M>, content: Native.NoTextInput<M, R>) => {
  const chip = o.look === "chip"
  return h.view
    .key(o.key)
    .style({ alignItems: "flex-start" })
    .children(
      KitPressable(h, {
        onPress: o.onToggle(true),
        props: { pressedStyle, hitSlop: { top: 11, bottom: 11, left: space[1], right: space[1] } }
      })
        .props({ role: "button", accessible: true, accessibilityLabel: o.label })
        .style(
          chip
            ? { paddingHorizontal: 6, borderWidth: 1, borderColor: color.lineStrong, borderRadius: radius[1] }
            : { minHeight: layout.touchTarget - 22, justifyContent: "center" }
        )
        .children(
          Text(h, { role: chip ? "small" : "label", tone: chip ? "quiet" : "default" })
            .style(chip ? {} : { textDecorationLine: "underline", textDecorationColor: color.lineStrong })
            .children(o.label)
        ),
      Sheet(h, { key: "sheet", open: o.open, title: o.title, onClose: o.onToggle(false) }, content)
    )
}
