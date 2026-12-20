import {
  Facts,
  Heading,
  NavLink,
  Pressable,
  Row,
  Scene,
  ScreenReaderOnly,
  Skeleton,
  Stack
} from "@tutor/design-system/web"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { ItemMenu } from "../item-menu/item-menu.web.ts"
import { EmptyState } from "../page/page.web.ts"
import {
  beatFacts,
  beatMenu,
  inOrder,
  noBeats,
  pinButton,
  type SavedBeat,
  type SavedBeatsOptions
} from "./saved-beats.logic.ts"

const Beat = <M>(
  h: Html.H<M>,
  beat: SavedBeat<M, View.Content<M, never>>,
  { key, now }: Pick<SavedBeatsOptions<M, unknown>, "key" | "now">
) =>
  ItemMenu(
    h,
    beatMenu(key, beat),
    h.article.class("c-saved-beat").children(
      Scene(h, { label: `The scene of ${beat.title}`, size: "compact" })
        .class("c-saved-beat-scene")
        .children(beat.preview),
      Stack(h, { gap: 3, align: "start" })
        .class("c-saved-beat-words")
        .children(
          Heading(h, 3)
            .class("c-saved-beat-title")
            .children(NavLink(h, { label: beat.title, href: beat.href })),
          Facts(h, { layout: "columns" }, beatFacts(beat, now)),
          Row(h).children(Pressable(h, pinButton(beat)))
        )
    )
  )

export const SavedBeats = <M>(h: Html.H<M>, o: SavedBeatsOptions<M, View.Content<M, never>>) => {
  if (o.loading === true) {
    return h.div.attr("role", "status").children(
      ScreenReaderOnly(h).children("Loading"),
      h.div
        .class("c-saved-beats")
        .attrs({ "data-layout": o.layout, "aria-hidden": "true" })
        .children(["first", "second", "third"].map((key) => h.div.key(key).children(Skeleton(h, { height: 220 }))))
    )
  }
  return o.beats.length === 0
    ? EmptyState(h, noBeats)
    : h.ul
        .class("c-saved-beats")
        .attrs({ "aria-label": "Saved beats", "data-layout": o.layout })
        .children(inOrder(o.beats).map((beat) => h.li.key(beat.key).children(Beat(h, beat, o))))
}
