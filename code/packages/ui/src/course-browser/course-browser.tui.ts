import type { OpenTui } from "@effect/ui-opentui"
import { Heading, Skeleton, Stack, TextField } from "@tutor/design-system/tui"
import { CourseCard } from "../course-card/course-card.tui.ts"
import { EmptyState } from "../page/page.tui.ts"
import {
  cardLayout,
  type CourseBrowserOptions,
  loadingCards,
  noCourses,
  resultWords,
  searchField
} from "./course-browser.logic.ts"

const Results = <M>(h: OpenTui.Tags<M>, o: CourseBrowserOptions<M>) => {
  if (o.state === "empty") return EmptyState(h, noCourses(o))
  if (o.state === "loading") {
    return Stack(h, { gap: 4 }).children(loadingCards.map((key) => Skeleton(h, { lines: 3 }).key(key)))
  }
  const layout = cardLayout(o)
  return Stack(h, { gap: 4 })
    .attr("aria-label", "Courses")
    .children(o.courses.map(({ key, ...course }) => CourseCard(h, { ...course, layout, list: o.key }).key(key)))
}

export const CourseBrowser = <M>(h: OpenTui.Tags<M>, o: CourseBrowserOptions<M>) =>
  Stack(h, { gap: 4 })
    .key(o.key)
    .children(
      TextField(h, searchField(o)),
      o.state !== "empty" && Heading(h, 2).children(resultWords(o)),
      Results(h, o)
    )
