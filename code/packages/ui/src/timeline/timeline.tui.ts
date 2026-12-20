import type { OpenTui } from "@effect/ui-opentui"
import { Mark, Node, Point, Stack, Text, Time, Track } from "@tutor/design-system/tui"
import { opacity } from "@tutor/design-system/tokens"
import { ItemMenu } from "../item-menu/item-menu.tui.ts"
import { RANGE_SIGNAL, timeline, type TimelineOptions, type TimelinePointView } from "./timeline.logic.ts"

const Words = <M>(h: OpenTui.Tags<M>, { detail, node, text, when }: TimelinePointView<M>) =>
  Stack(h).children(
    typeof when === "string" ? Text(h, { tone: "muted" }).children(when) : Time(h, { ...when, tone: "muted" }),
    node === undefined ? Text(h, { role: "label" }).children(text) : Node(h, node),
    detail !== undefined && Text(h, { tone: "quiet" }).children(detail)
  )

/** The points down a line, whatever the width, so their words can wrap. A stretch is a heavy line between its points. */
export const Timeline = <M>(h: OpenTui.Tags<M>, o: TimelineOptions<M>) => {
  const { label, points, range } = timeline(o)
  return Stack(h, { gap: 3 }).children(
    Track(h, { label, axis: "vertical" }).children(
      points.map((point, at) =>
        Point(h, {
          axis: "vertical",
          signal: point.signal,
          stretch: point.inRange,
          last: at === points.length - 1
        })
          .key(point.id)
          .style({ opacity: point.dimmed ? opacity.dimmed : 1 })
          .children(point.menu === undefined ? Words(h, point) : ItemMenu(h, point.menu, Words(h, point)))
      )
    ),
    range !== undefined && Text(h).children(Mark(h, RANGE_SIGNAL).children(range))
  )
}
