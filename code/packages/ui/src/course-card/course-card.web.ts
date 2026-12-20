import { Facts, Heading, NavLink, Stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { type CourseCardOptions, courseFacts, openName } from "./course-card.logic.ts"

export const CourseCard = <M>(h: Html.H<M>, o: CourseCardOptions) =>
  h.article
    .class("c-course-card")
    .attr("data-layout", o.layout ?? "row")
    .children(
      Stack(h, { gap: 3 })
        .class("c-course-card-words")
        .children(
          Stack(h, { gap: 1 }).children(
            Heading(h, 3).class("c-course-card-title").children(o.title),
            Text(h, { tone: "quiet" }).children(o.description),
            o.progress !== undefined && Text(h, { role: "small" }).children(o.progress)
          ),
          Facts(h, { layout: "columns" }, courseFacts(o))
        ),
      NavLink(h, { label: "Open", href: o.href, emphasis: "plain" }).attr("aria-label", openName(o))
    )
