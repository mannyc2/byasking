import { Heading, NavLink, Stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { Emblem } from "../emblem/emblem.web.ts"
import { type CourseCardOptions, openName } from "./course-card.logic.ts"

/**
 * A tile wears its cover across the top, a row has it at the start. The title's link covers all of it. It says what the
 * course teaches and nothing else: how many skills and sources it has is for the course's own page.
 */
export const CourseCard = <M>(h: Html.H<M>, o: CourseCardOptions) => {
  const layout = o.layout ?? "row"
  return h.article
    .class("c-course-card")
    .attr("data-layout", layout)
    .children(
      Emblem(h, { title: o.title, size: layout === "tile" ? "cover" : "regular" }),
      Stack(h, { gap: 1 })
        .class("c-course-card-words")
        .children(
          Heading(h, 3)
            .class("c-course-card-title")
            .children(NavLink(h, { label: o.title, href: o.href }).attr("aria-label", openName(o))),
          Text(h, { role: "small", tone: "quiet" }).children(o.description),
          o.progress !== undefined && Text(h, { role: "small" }).children(o.progress)
        )
    )
}
