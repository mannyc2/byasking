import type { Native } from "@effect/ui-native"
import { Announce, Heading, Skeleton, Stack, TextField } from "@tutor/design-system/native"
import { space } from "@tutor/design-system/tokens"
import { CourseCard } from "../course-card/course-card.native.ts"
import { EmptyState } from "../page/page.native.ts"
import {
  cardLayout,
  type CourseBrowserOptions,
  loadingCards,
  noCourses,
  resultWords,
  searchField,
  spokenResults
} from "./course-browser.logic.ts"

const Results = <M>(h: Native.Tags<M>, o: CourseBrowserOptions<M>) => {
  if (o.state === "empty") return EmptyState(h, noCourses(o))
  if (o.state === "loading") {
    return h.view.children(
      loadingCards.map((key) =>
        h.view
          .key(key)
          .style({ paddingVertical: space[5] })
          .children(Skeleton(h, { role: "small", lines: 3 }))
      )
    )
  }
  const layout = cardLayout(o)
  return Stack(h, { gap: layout === "tile" ? 4 : 0 })
    .props({ role: "list", accessibilityLabel: "Courses" })
    .children(
      o.courses.map(({ key, ...course }) =>
        h.view
          .key(key)
          .prop("role", "listitem")
          .children(CourseCard(h, { ...course, layout }))
      )
    )
}

export const CourseBrowser = <M>(h: Native.Tags<M>, o: CourseBrowserOptions<M>) =>
  Stack(h, { gap: 6 })
    .key(o.key)
    .children(
      TextField(h, searchField(o)),
      o.state !== "empty" && Heading(h, 2, { role: "subheading" }).children(resultWords(o)),
      Announce(h, { text: spokenResults(o) }),
      Results(h, o)
    )
