import type { Native } from "@effect/ui-native"
import { Facts, Heading, NavLink, Row, Stack, Text } from "@tutor/design-system/native"
import { color } from "@tutor/design-system/native/theme"
import { radius, space } from "@tutor/design-system/tokens"
import { type CourseCardOptions, courseFacts, openName } from "./course-card.logic.ts"

const edge = (tile: boolean): Native.ViewStyle =>
  tile
    ? { padding: space[5], borderWidth: 1, borderColor: color.line, borderRadius: radius[2] }
    : { paddingVertical: space[5], borderTopWidth: 1, borderTopColor: color.line }

export const CourseCard = <M>(h: Native.Tags<M>, o: CourseCardOptions) =>
  Stack(h, { gap: 3 })
    .style(edge(o.layout === "tile"))
    .children(
      Stack(h, { gap: 1 }).children(
        Heading(h, 3).children(o.title),
        Text(h, { tone: "quiet" }).children(o.description),
        o.progress !== undefined && Text(h, { role: "small" }).children(o.progress)
      ),
      Facts(h, { layout: "columns" }, courseFacts(o)),
      Row(h).children(
        NavLink(h, { label: "Open", href: o.href, emphasis: "plain" }).prop("accessibilityLabel", openName(o))
      )
    )
