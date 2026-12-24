import { filtersAfter, HistoryLogic, HistoryMessage, historyParts } from "@tutor/client/history"
import { GetHistory } from "@tutor/client/reads"
import { FilterBar, HistoryList } from "@tutor/ui/dashboard/web"
import { Layer } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Head, Router } from "effect/ui"
import { Html } from "effect/ui/html"
import { courseLinks } from "@tutor/client/routes"
import { AppRoute } from "../routes.ts"
import { ReadsLive } from "../services/live.ts"
import { Failure, Loading, Screen } from "./parts.ts"

/** The filters go in the address, so a link or a reload keeps them. */
const filter = (...now: Parameters<typeof filtersAfter>) =>
  Router.replace(AppRoute, AppRoute.History({ search: filtersAfter(...now) })).pipe(Command.asNoop)

/** Every session, a day at a time, with how each skill in it went. Filtered by course and by result. */
export const HistoryPage = Html.component(HistoryLogic)
  .make({
    update: {
      PickedCourse: ($, picked) => $.run(filter($.props, picked)),
      PickedKind: ($, picked) => $.run(filter($.props, picked)),
      ClearedFilters: ($, cleared) => $.run(filter($.props, cleared))
    },
    head: () => [Head.title("History")],
    view: (h, model) => {
      const { course, kind, now } = h.props
      const { history } = h.queries
      if (AsyncResult.isFailure(history)) {
        return Screen(
          h,
          "History"
        )(
          Failure(h, {
            cause: history.cause,
            what: "your history",
            returnTo: AppRoute.History.href({ search: course === undefined ? { kind } : { course, kind } }),
            onRetry: HistoryMessage.PressedRetry(),
            retrying: history.waiting
          })
        )
      }
      if (now === null) return Screen(h, "History")(Loading(h, "Loading your history.", 8))
      const { filters, list } = historyParts(courseLinks, model, { course, kind, now }, h.queries)
      return Screen(h, "History", FilterBar(h, filters))(HistoryList(h, list))
    }
  })
  .pipe(Component.provide(GetHistory.layer.pipe(Layer.provideMerge(ReadsLive))))
