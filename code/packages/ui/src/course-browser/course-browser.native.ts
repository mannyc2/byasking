import type { Native } from "@effect/ui-native"
import { Announce, Skeleton, Stack, TextField } from "@tutor/design-system/native"
import { space } from "@tutor/design-system/tokens"
import { CourseCard } from "../course-card/course-card.native.ts"
import { panelLook } from "../panel/panel.native.ts"
import { EmptyState } from "../page/page.native.ts"
import {
  cardLayout,
  type CourseBrowserOptions,
  type CourseSearchOptions,
  loadingCards,
  noCourses,
  searchField,
  spokenResults
} from "./course-browser.logic.ts"

/** The search alone, for the head of what it searches. */
export const CourseSearch = <M>(h: Native.Tags<M>, o: CourseSearchOptions<M>) => TextField(h, searchField(o))

const Results = <M>(h: Native.Tags<M>, o: CourseBrowserOptions<M>) => {
  if (o.state === "empty") return EmptyState(h, noCourses(o))
  if (o.state === "loading") {
    return h.view.children(
      loadingCards.map((key) =>
        h.view
          .key(key)
          .style({ ...panelLook(), padding: space[5], marginBottom: space[3] })
          .children(Skeleton(h, { role: "small", lines: 3 }))
      )
    )
  }
  const layout = cardLayout(o)
  return Stack(h, { gap: layout === "tile" ? 4 : 3 })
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

/** What was found. How many there are is only said to VoiceOver. */
export const CourseBrowser = <M>(h: Native.Tags<M>, o: CourseBrowserOptions<M>) =>
  Stack(h, { gap: 4 })
    .key(o.key)
    .children(Announce(h, { text: spokenResults(o) }), Results(h, o))
