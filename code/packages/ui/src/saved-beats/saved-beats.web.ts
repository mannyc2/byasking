import { Heading, Menu, NavLink, Pressable, ScreenReaderOnly, Skeleton, Stack } from "@tutor/design-system/web"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { Meta } from "../meta/meta.web.ts"
import { EmptyState } from "../page/page.web.ts"
import {
  beatMenu,
  beatMeta,
  inOrder,
  noBeats,
  pinButton,
  type SavedBeat,
  type SavedBeatsOptions
} from "./saved-beats.logic.ts"

/** The title links to the beat, and all of the card can be pressed. What's done to it sits beside the title, on top. */
const Beat = <M>(
  h: Html.H<M>,
  beat: SavedBeat<M, View.Content<M, never>>,
  { key, now }: Pick<SavedBeatsOptions<M, unknown>, "key" | "now">
) =>
  h.article.class("c-beat").children(
    // The scene again, drawn small. The title says what it is.
    h.div.class("c-beat-scene").attrs({ "aria-hidden": "true", inert: "" }).children(beat.preview),
    h.div.class("c-beat-foot").children(
      Stack(h, { gap: 1, align: "start" })
        .class("c-beat-words")
        .children(
          Heading(h, 3, { role: "label" }).children(
            NavLink(h, { label: beat.title, href: beat.href }).class("c-beat-link")
          ),
          Meta(h, beatMeta(beat, now))
        ),
      h.div.class("c-beat-acts").children(Pressable(h, pinButton(beat)), Menu(h, beatMenu(key, beat)))
    )
  )

export const SavedBeats = <M>(h: Html.H<M>, o: SavedBeatsOptions<M, View.Content<M, never>>) => {
  if (o.loading === true) {
    return h.div.attr("role", "status").children(
      ScreenReaderOnly(h).children("Loading"),
      h.div
        .class("c-beats")
        .attrs({ "data-layout": o.layout, "aria-hidden": "true" })
        .children(["first", "second", "third"].map((key) => h.div.key(key).children(Skeleton(h, { height: 240 }))))
    )
  }
  return o.beats.length === 0
    ? EmptyState(h, noBeats)
    : h.ul
        .class("c-beats")
        .attrs({ "aria-label": "Saved beats", "data-layout": o.layout })
        .children(
          inOrder(o.beats).map((beat) =>
            h.li
              .class("c-panel")
              .key(beat.key)
              .children(Beat(h, beat, o))
          )
        )
}
