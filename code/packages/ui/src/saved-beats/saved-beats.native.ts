import type { Native } from "@effect/ui-native"
import { Link as KitLink } from "@effect/ui-native/kit/Link"
import { Announce, Grid, Menu, Pressable, Row, Skeleton, Stack, Text } from "@tutor/design-system/native"
import { color, pressedStyle } from "@tutor/design-system/native/theme"
import { layout, space } from "@tutor/design-system/tokens"
import { Meta } from "../meta/meta.native.ts"
import { EmptyState } from "../page/page.native.ts"
import { panelLook } from "../panel/panel.native.ts"
import {
  beatMenu,
  beatMeta,
  inOrder,
  noBeats,
  pinButton,
  type SavedBeat,
  type SavedBeatsOptions
} from "./saved-beats.logic.ts"

/** VoiceOver skips the small scene and reads the words, which say the same. */
const Beat = <M, R>(
  h: Native.Tags<M>,
  beat: SavedBeat<M, Native.NoTextInput<M, R>>,
  o: SavedBeatsOptions<M, unknown>
) =>
  h.view
    .key(beat.key)
    .prop("role", "listitem")
    .style({ ...panelLook(), overflow: "hidden" })
    .children(
      o.layout === "grid" &&
        h.view
          .props({ accessibilityElementsHidden: true, pointerEvents: "none" })
          .style({ padding: space[4], backgroundColor: color.sunken })
          .children(beat.preview),
      Row(h, { gap: 2 })
        .style({ paddingLeft: space[4], paddingRight: space[2], paddingVertical: space[2] })
        .children(
          KitLink(h, { href: beat.href, props: { pressedStyle } })
            .props({ accessible: true, accessibilityLabel: beat.title })
            .style({
              flexGrow: 1,
              flexShrink: 1,
              minHeight: layout.touchTarget,
              justifyContent: "center",
              gap: space[1],
              paddingVertical: space[1]
            })
            .children(Text(h, { role: "label" }).children(beat.title), Meta(h, beatMeta(beat, o.now))),
          Pressable(h, pinButton(beat)),
          Menu(h, beatMenu(o.key, beat))
        )
    )

/** A phone is one column wide either way, so `list` leaves the scenes out to show more beats at once. */
export const SavedBeats = <M, R = never>(h: Native.Tags<M>, o: SavedBeatsOptions<M, Native.NoTextInput<M, R>>) => {
  if (o.loading === true) {
    return Stack(h, { gap: 4 }).children(
      Announce(h, { text: "Loading" }),
      ["first", "second", "third"].map((key) => h.view.key(key).children(Skeleton(h, { height: 220 })))
    )
  }
  if (o.beats.length === 0) return EmptyState(h, noBeats)
  return h.view.props({ role: "list", accessibilityLabel: "Saved beats" }).children(
    Grid(
      h,
      { gap: 4, min: 280 },
      inOrder(o.beats).map((beat) => Beat(h, beat, o))
    )
  )
}
