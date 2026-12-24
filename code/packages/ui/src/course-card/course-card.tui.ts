import type { OpenTui } from "@effect/ui-opentui"
import { Box, Divider, Heading, Icon, NavLink, Row, Stack, Text } from "@tutor/design-system/tui"
import { type CourseCardOptions, courseMeta } from "./course-card.logic.ts"

export interface TerminalCourseCardOptions extends CourseCardOptions {
  /** Which of a screen's lists the card is in, when one course can be in two. */
  readonly list?: string
}

export const CourseCard = <M>(h: OpenTui.Tags<M>, o: TerminalCourseCardOptions) => {
  const card = Stack(h, { gap: 3 }).children(
    Stack(h).children(
      Heading(h, 3).children(o.title),
      Text(h, { tone: "quiet" }).children(o.description),
      o.progress !== undefined && Text(h).children(o.progress)
    ),
    Row(h, { gap: 5, wrap: true }).children(
      courseMeta(o).map(({ icon, words }) =>
        Row(h, { gap: 2 })
          .key(words)
          .children(
            icon !== undefined && Icon(h, { name: icon, tone: "muted" }),
            Text(h, { tone: "quiet" }).children(words)
          )
      )
    ),
    NavLink(h, { key: `${o.list ?? "open"}:${o.href}`, label: "Open", href: o.href, emphasis: "plain" })
  )
  return o.layout === "tile"
    ? Box(h, { pad: 4, line: true }).children(card)
    : Stack(h).children(Divider(h), h.box.style({ paddingY: 1 }).children(card))
}
