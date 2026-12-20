import { Announce, Heading, Skeleton, Stack, TextField } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { CourseCard } from "../course-card/course-card.web.ts"
import { EmptyState } from "../page/page.web.ts"
import {
  cardLayout,
  type CourseBrowserOptions,
  loadingCards,
  noCourses,
  resultWords,
  searchField,
  spokenResults
} from "./course-browser.logic.ts"

const Results = <M>(h: Html.H<M>, o: CourseBrowserOptions<M>) => {
  if (o.state === "empty") return EmptyState(h, noCourses(o))
  const list = h.ul.class("c-course-list")
  if (o.state === "loading") {
    return list
      .attrs({ "aria-hidden": "true", "data-layout": "row" })
      .children(loadingCards.map((key) => h.li.key(key).children(Skeleton(h, { role: "small", lines: 3 }))))
  }
  const layout = cardLayout(o)
  return list
    .attrs({ "aria-label": "Courses", "data-layout": layout })
    .children(o.courses.map(({ key, ...course }) => h.li.key(key).children(CourseCard(h, { ...course, layout }))))
}

export const CourseBrowser = <M>(h: Html.H<M>, o: CourseBrowserOptions<M>) =>
  Stack(h, { gap: 6 })
    .key(o.key)
    .children(
      h.search.class("c-course-search").children(TextField(h, searchField(o))),
      o.state !== "empty" && Heading(h, 2, { role: "subheading" }).children(resultWords(o)),
      Announce(h, { text: spokenResults(o) }),
      Results(h, o)
    )
