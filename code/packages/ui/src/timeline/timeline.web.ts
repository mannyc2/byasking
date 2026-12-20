import { Mark, Node, Point, Span, Stack, stack, Text, Time, Track } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { ItemMenu } from "../item-menu/item-menu.web.ts"
import { RANGE_SIGNAL, timeline, type TimelineOptions, type TimelinePointView } from "./timeline.logic.ts"

const look = { role: "small", tone: "muted" } as const

const Words = <M>(h: Html.H<M>, { detail, node, text, when }: TimelinePointView<M>) =>
  stack(h.div.class("c-tl-words"), { gap: 1 }).children(
    typeof when === "string" ? Span(h, look).children(when) : Time(h, { ...when, ...look }),
    node === undefined ? Span(h, { role: "label" }).children(text) : Node(h, node),
    detail !== undefined && Span(h, { role: "small", tone: "quiet" }).children(detail)
  )

/** In a narrow window a horizontal one runs down instead, so no words are cut. */
export const Timeline = <M>(h: Html.H<M>, o: TimelineOptions<M>) => {
  const { axis, label, points, range } = timeline(o)
  return Stack(h, { gap: 5 }).children(
    Track(h, { label, axis })
      .class("c-tl")
      .children(
        points.map((point) =>
          Point(h, { axis, signal: point.signal })
            .class("c-tl-point")
            .key(point.id)
            .attrs({ "data-range": point.inRange ? "" : undefined, "data-dimmed": point.dimmed ? "" : undefined })
            .children(point.menu === undefined ? Words(h, point) : ItemMenu(h, point.menu, Words(h, point)))
        )
      ),
    range !== undefined && Text(h, { role: "small" }).children(Mark(h, RANGE_SIGNAL).children(range))
  )
}
