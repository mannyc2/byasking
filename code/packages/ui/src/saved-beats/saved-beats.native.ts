import type { Native } from "@effect/ui-native"
import { Link as KitLink } from "@effect/ui-native/kit/Link"
import { Announce, Facts, Grid, Pressable, Row, Scene, Skeleton, Stack, Text } from "@tutor/design-system/native"
import { color, pressedStyle } from "@tutor/design-system/native/theme"
import { layout } from "@tutor/design-system/tokens"
import { ItemMenu } from "../item-menu/item-menu.native.ts"
import { EmptyState } from "../page/page.native.ts"
import {
  beatFacts,
  beatMenu,
  inOrder,
  noBeats,
  pinButton,
  type SavedBeat,
  type SavedBeatsOptions
} from "./saved-beats.logic.ts"

/** The title links to the beat. It wraps, which `NavLink` doesn't. */
const Title = <M>(h: Native.Tags<M>, { href, title }: SavedBeat<M, unknown>) =>
  KitLink(h, { href, props: { pressedStyle } })
    .props({ accessible: true, accessibilityLabel: title })
    .style({ minHeight: layout.touchTarget, justifyContent: "center" })
    .children(
      Text(h, { role: "subheading" })
        .style({ textDecorationLine: "underline", textDecorationColor: color.lineStrong })
        .children(title)
    )

/** VoiceOver skips the small scene and reads the words, which say the same. */
const Beat = <M, R>(
  h: Native.Tags<M>,
  beat: SavedBeat<M, Native.NoTextInput<M, R>>,
  o: SavedBeatsOptions<M, unknown>
) =>
  Stack(h, { gap: 3 }).children(
    o.layout === "grid" && Scene(h, { label: `The scene of ${beat.title}`, size: "compact" }).children(beat.preview),
    ItemMenu(h, beatMenu(o.key, beat), Title(h, beat)),
    Facts(h, { layout: "columns" }, beatFacts(beat, o.now)),
    Row(h).children(Pressable(h, pinButton(beat)))
  )

/** A phone is one column wide either way, so `list` leaves the scenes out to show more beats at once. */
export const SavedBeats = <M, R = never>(h: Native.Tags<M>, o: SavedBeatsOptions<M, Native.NoTextInput<M, R>>) => {
  if (o.loading === true) {
    return Stack(h, { gap: 6 }).children(
      Announce(h, { text: "Loading" }),
      ["first", "second", "third"].map((key) => h.view.key(key).children(Skeleton(h, { height: 220 })))
    )
  }
  if (o.beats.length === 0) return EmptyState(h, noBeats)
  const beats = inOrder(o.beats)
  return h.view.props({ role: "list", accessibilityLabel: "Saved beats" }).children(
    Grid(
      h,
      { gap: 8, min: 280 },
      beats.map((beat) =>
        h.view
          .key(beat.key)
          .prop("role", "listitem")
          .children(Beat(h, beat, o))
      )
    )
  )
}
