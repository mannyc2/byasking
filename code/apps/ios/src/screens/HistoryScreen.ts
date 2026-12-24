/**
 * Everything the learner and their agents did, a day at a time, filtered by
 * course and by kind. The filters live in the route, so a link opens History
 * filtered, and they wait behind one button, as a phone has room for.
 */
import { invalidateAll } from "@tutor/client/readAgain"
import { Native } from "@effect/ui-native"
import { filtersAfter, HistoryLogic, HistoryMessage, historyParts } from "@tutor/client/history"
import { GetHistory, ListCourses, ReadsLive } from "@tutor/client/reads"
import { Stack } from "@tutor/design-system/native"
import { FilterBar, HistoryList } from "@tutor/ui/dashboard/native"
import { Effect, Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { swap } from "../navigation.ts"
import { courseLinks } from "@tutor/client/routes"
import { IosRoute } from "../routes.ts"
import { felt, PlayHaptic } from "../services/haptics.ts"
import { Failure, Loading, Screen } from "./parts.ts"

const ScreenMessage = UiSchema.TaggedEnum({
  ToggledSheet: { open: Schema.Boolean },
  PulledRefresh: {},
  Refreshed: {}
})

const Refresh = Command.make("RefreshHistory", {}, () =>
  Effect.as(invalidateAll(GetHistory, ListCourses), ScreenMessage.Refreshed())
)

/** The filters go in the route, so a link keeps them. The screen stays as it was: same entry, same key. */
const filter = (...now: Parameters<typeof filtersAfter>) => swap(IosRoute.History({ search: filtersAfter(...now) }))

export const HistoryScreen = Native.component(HistoryLogic, {
  message: ScreenMessage,
  model: Schema.Struct({ sheet: Schema.Boolean, refreshing: Schema.Boolean })
})
  .make({
    init: () => ({ sheet: false, refreshing: false }),
    update: {
      PickedCourse: ($, picked) => $.run(filter($.props, picked), felt("select")),
      PickedKind: ($, picked) => $.run(filter($.props, picked), felt("select")),
      ClearedFilters: ($, cleared) => $.evolve({ sheet: false }).run(filter($.props, cleared)),
      ToggledSheet: ($, { open }) => $.evolve({ sheet: open }),
      PulledRefresh: ($) => $.evolve({ refreshing: true }).run(Refresh.make()),
      Refreshed: ($) => $.evolve({ refreshing: false })
    },
    view: (h, model) => {
      const { course, kind, now } = h.props
      const { history } = h.queries
      if (AsyncResult.isFailure(history)) {
        const { cause, waiting } = history
        return Screen(h, { header: "History" })(
          Failure(h, { cause, what: "your history", onRetry: HistoryMessage.PressedRetry(), retrying: waiting })
        )
      }
      // The filters wait for the history: the list's own loading state would announce over theirs.
      if (now === null || !AsyncResult.isSuccess(history)) {
        return Screen(h, { header: "History" })(Loading(h, "Loading your history.", 8))
      }
      const { filters, list } = historyParts(courseLinks, model, { course, kind, now }, h.queries)
      const refresh = { refreshing: model.refreshing, onRefresh: ScreenMessage.PulledRefresh() }
      const sheet = { open: model.sheet, onToggle: (open: boolean) => ScreenMessage.ToggledSheet({ open }) }
      return Screen(h, { header: "History", refresh })(
        Stack(h, { gap: 6 }).children(FilterBar(h, { ...filters, layout: "sheet", sheet }), HistoryList(h, list))
      )
    }
  })
  .pipe(Component.provide(Layer.mergeAll(GetHistory.layer, PlayHaptic.layer).pipe(Layer.provideMerge(ReadsLive))))
