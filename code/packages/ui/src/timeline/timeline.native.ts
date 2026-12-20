import type { Native } from "@effect/ui-native"
import { Mark, Node, Point, Span, Stack, Text, Time, Track } from "@tutor/design-system/native"
import { hue } from "@tutor/design-system/native/theme"
import { opacity, space } from "@tutor/design-system/tokens"
import { ItemMenu } from "../item-menu/item-menu.native.ts"
import { RANGE_SIGNAL, timeline, type TimelineOptions, type TimelinePointView } from "./timeline.logic.ts"

const look = { role: "small", tone: "muted" } as const
/** The dot's width, and the middle of the line through it. */
const DOT = 15
const BAND = 5

const Words = <M>(h: Native.Tags<M>, { detail, node, text, when }: TimelinePointView<M>) =>
  Stack(h, { gap: 1 }).children(
    typeof when === "string" ? Span(h, look).children(when) : Time(h, { ...when, ...look }),
    node === undefined ? Text(h, { role: "label" }).children(text) : Node(h, node),
    detail !== undefined && Text(h, { role: "small", tone: "quiet" }).children(detail)
  )

const Band = <M>(h: Native.Tags<M>) =>
  h.view.prop("accessibilityElementsHidden", true).style({
    position: "absolute",
    left: (DOT - BAND) / 2,
    top: DOT,
    bottom: -space[3],
    width: BAND,
    backgroundColor: hue.attention.line
  })

/** A phone has no room for points side by side, so both axes run down, as they do in a narrow window. */
export const Timeline = <M>(h: Native.Tags<M>, o: TimelineOptions<M>) => {
  const { label, points, range } = timeline(o)
  return Stack(h, { gap: 5 }).children(
    Track(h, { label, axis: "vertical" }).children(
      points.map((point) =>
        Point(h, { axis: "vertical", signal: point.signal })
          .key(point.id)
          .style({ opacity: point.dimmed ? opacity.dimmed : 1 })
          .children(
            point.inRange && Band(h),
            point.menu === undefined ? Words(h, point) : ItemMenu(h, point.menu, Words(h, point))
          )
      )
    ),
    range !== undefined && Text(h, { role: "small" }).children(Mark(h, RANGE_SIGNAL).children(range))
  )
}
