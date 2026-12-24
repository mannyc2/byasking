import { OpenTui } from "@effect/ui-opentui"
import { isBroken, needsManage } from "@tutor/client/failures"
import { filtersAfter, HistoryLogic, HistoryMessage, historyParts } from "@tutor/client/history"
import { Stack } from "@tutor/design-system/tui"
import { FilterBar, HistoryList } from "@tutor/ui/dashboard/tui"
import { Command, Router } from "effect/ui"
import { courseLinks } from "@tutor/client/routes"
import { TuiRoute } from "../routes.ts"
import { OnTheWeb } from "./OnTheWeb.ts"
import { Failure, Loading, Screen } from "./parts.ts"

/** The filters go in the address, so going back to the screen keeps them. */
const filter = (...now: Parameters<typeof filtersAfter>) =>
  Router.replace(TuiRoute, TuiRoute.History({ search: filtersAfter(...now) })).pipe(Command.asNoop)

/** Everything the learner and their agents did, a day at a time, filtered by course and by kind. */
export const HistoryScreen = OpenTui.component(HistoryLogic).make({
  update: {
    PickedCourse: ($, picked) => $.run(filter($.props, picked)),
    PickedKind: ($, picked) => $.run(filter($.props, picked)),
    ClearedFilters: ($, cleared) => $.run(filter($.props, cleared))
  },
  view: (h, model) => {
    const { course, kind, now } = h.props
    const { history } = h.queries
    if (isBroken(history)) {
      if (needsManage(history.cause)) {
        const props = { says: "Your whole history is on the website.", path: "/history" }
        return Screen(h, "History", OnTheWeb(h, { key: "web", props }))
      }
      const retry = { onRetry: HistoryMessage.PressedRetry(), retrying: history.waiting }
      return Screen(h, "History", Failure(h, { ...retry, cause: history.cause, what: "your history" }))
    }
    if (now === null) return Screen(h, "History", Loading(h, "Loading your history.", 8))
    const { filters, list } = historyParts(courseLinks, model, { course, kind, now }, h.queries)
    return Screen(
      h,
      "History",
      Stack(h, { gap: 6 }).children(FilterBar(h, { ...filters, layout: "row" }), HistoryList(h, list))
    )
  }
})
