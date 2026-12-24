import { Announce, Icon, NavLink, Skeleton, Stack, TextField } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { CourseCard } from "../course-card/course-card.web.ts"
import { EmptyState } from "../page/page.web.ts"
import {
  type CourseBrowserOptions,
  type CourseSearchOptions,
  loadingCards,
  noCourses,
  searchField,
  spokenResults
} from "./course-browser.logic.ts"

/** The search alone, for the head of the page it searches. Its label is for screen readers: the glass says it. */
export const CourseSearch = <M>(h: Html.H<M>, o: CourseSearchOptions<M>) =>
  h.search
    .class("c-course-search")
    .children(Icon(h, { name: "search" }), TextField(h, { ...searchField(o), hideLabel: true }))

/** Rows, however many there are, so what each one teaches runs wide enough to read. */
const Results = <M>(h: Html.H<M>, o: CourseBrowserOptions<M>) => {
  if (o.state === "empty") return EmptyState(h, noCourses(o))
  const list = h.ul.class("c-panel c-rows c-course-list")
  if (o.state === "loading") {
    return list
      .attr("aria-hidden", "true")
      .children(loadingCards.map((key) => h.li.key(key).children(Skeleton(h, { role: "small", lines: 3 }))))
  }
  return list.attr("aria-label", "Courses").children(
    o.courses.map(({ key, ...course }) =>
      h.li.key(key).children(
        CourseCard(h, { ...course, layout: "row" }),
        // The title's link already covers the row and says this to a screen reader, so this one is only to look at.
        NavLink(h, { label: "Start", href: course.href, emphasis: "soft", size: "small" })
          .class("c-course-start")
          .attrs({ "aria-hidden": "true", tabindex: "-1" })
      )
    )
  )
}

/** What was found. How many there are is only said to screen readers, who can't see the list change. */
export const CourseBrowser = <M>(h: Html.H<M>, o: CourseBrowserOptions<M>) =>
  Stack(h, { gap: 4 })
    .key(o.key)
    .children(Announce(h, { text: spokenResults(o) }), Results(h, o))
