/**
 * Everything the learner and their agents did, a day at a time, filtered by
 * course and by kind. The filters live in the route, so a link opens History
 * filtered, and they wait behind one button, as a phone has room for.
 */
import { Native } from "@effect/ui-native"
import { Stack } from "@tutor/design-system/native"
import { CourseId, SkillId } from "@tutor/domain"
import type { HistoryState } from "@tutor/ui/dashboard/logic"
import { FilterBar, HistoryList } from "@tutor/ui/dashboard/native"
import { Effect, Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { go, swap } from "../navigation.ts"
import { HistoryKind, IosRoute } from "../routes.ts"
import { PlayHaptic } from "../services/haptics.ts"
import { checkPlace, filteredHistory, GetHistory } from "../services/history.ts"
import { ListCourses, ReadsLive } from "../services/queries.ts"
import { Failure, Loading, Screen } from "./parts.ts"

/** Entries shown at first, and added by each press of "Show more". */
const PAGE = 50

const HistoryMessage = UiSchema.TaggedEnum({
  PickedCourse: { value: Schema.String },
  PickedKind: { value: Schema.String },
  ClearedFilters: {},
  ToggledSheet: { open: Schema.Boolean },
  OpenedMenu: { check: Schema.String, open: Schema.Boolean },
  OpenedDetails: { check: Schema.String, open: Schema.Boolean },
  PickedAction: { check: Schema.String },
  PressedMore: {},
  PressedRetry: {},
  PulledRefresh: {},
  Refreshed: {}
})

const kinds: ReadonlyArray<{ readonly value: HistoryKind; readonly label: string }> = [
  { value: "all", label: "Everything" },
  { value: "sessions", label: "Sessions" },
  { value: "correct", label: "Correct" },
  { value: "partial", label: "Partly right" },
  { value: "wrong", label: "Wrong" }
]

const ALL = "all"
const isKind = Schema.is(HistoryKind)
const isCourse = Schema.is(CourseId)

/** The filters go in the route, so a link keeps them. The screen stays as it was: same entry, same key. */
const filterTo = (course: CourseId | undefined, kind: HistoryKind) =>
  swap(IosRoute.History({ search: course === undefined ? { kind } : { course, kind } }))

const tick = () => PlayHaptic.make({ kind: "select" }).pipe(Command.asNoop)

const readAgain = Effect.all([GetHistory.invalidate(), ListCourses.invalidate()])
const ReadAgain = Command.make("ReadHistoryAgain", {}, () => Effect.as(readAgain, Component.noop))
const Refresh = Command.make("RefreshHistory", {}, () => Effect.as(readAgain, HistoryMessage.Refreshed()))

export const HistoryScreen = Native.component({
  name: "HistoryScreen",
  props: Schema.Struct({
    course: Schema.optional(CourseId),
    kind: HistoryKind,
    now: Schema.NullOr(Schema.DateTimeZoned)
  }),
  model: Schema.Struct({
    shown: Schema.Int,
    sheet: Schema.Boolean,
    refreshing: Schema.Boolean,
    menuOpen: Schema.NullOr(Schema.String),
    detailsOpen: Schema.NullOr(Schema.String)
  }),
  message: HistoryMessage,
  queries: {
    courses: { query: ListCourses, args: () => ({}) },
    history: { query: GetHistory, args: () => ({}) }
  }
})
  .make({
    init: () => ({ shown: PAGE, sheet: false, refreshing: false, menuOpen: null, detailsOpen: null }),
    update: {
      PickedCourse: ($, { value }) =>
        $.evolve({ shown: PAGE })
          .run(filterTo(isCourse(value) && value !== ALL ? value : undefined, $.props.kind))
          .run(tick()),
      PickedKind: ($, { value }) =>
        $.evolve({ shown: PAGE })
          .run(filterTo($.props.course, isKind(value) ? value : ALL))
          .run(tick()),
      ClearedFilters: ($) => $.evolve({ shown: PAGE, sheet: false }).run(filterTo(undefined, ALL)),
      ToggledSheet: ($, { open }) => $.evolve({ sheet: open }),
      OpenedMenu: ($, { check, open }) => $.evolve({ menuOpen: open ? check : null }),
      OpenedDetails: ($, { check, open }) => $.evolve({ detailsOpen: open ? check : null }),
      // A grade is changed or removed on its skill's screen, beside the level it counts towards.
      PickedAction: ($, { check }) => {
        const { history } = $.queries
        const place = AsyncResult.isSuccess(history) ? checkPlace(history.value, check) : undefined
        if (place === undefined) return $.evolve({ menuOpen: null })
        const params = { courseId: place.courseId, skillId: SkillId.make(place.skillId) }
        return $.evolve({ menuOpen: null }).run(go(IosRoute.Skill({ params })))
      },
      PressedMore: ($) => $.evolve({ shown: $.model.shown + PAGE }),
      PressedRetry: ($) => $.run(ReadAgain.make()),
      PulledRefresh: ($) => $.evolve({ refreshing: true }).run(Refresh.make()),
      Refreshed: ($) => $.evolve({ refreshing: false })
    },
    view: (h, model) => {
      const { course, kind, now } = h.props
      const { courses, history } = h.queries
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
      const filtered = course !== undefined || kind !== ALL
      const entries = filteredHistory(history.value, { course, kind })
      const state: HistoryState =
        entries.length === 0 ? { _tag: "Empty", filtered } : { _tag: "Ready", entries: entries.slice(0, model.shown) }
      const titles = AsyncResult.isSuccess(courses) ? courses.value.courses : []
      const refresh = { refreshing: model.refreshing, onRefresh: HistoryMessage.PulledRefresh() }
      const left = entries.length - model.shown
      return Screen(h, { header: "History", refresh })(
        Stack(h, { gap: 6 }).children(
          FilterBar(h, {
            key: "filters",
            label: "Filter your history",
            layout: "sheet",
            sheet: { open: model.sheet, onToggle: (open) => HistoryMessage.ToggledSheet({ open }) },
            filters: [
              {
                key: "course",
                label: "Course",
                value: course ?? ALL,
                all: ALL,
                choices: [
                  { value: ALL, label: "All courses" },
                  ...titles.map(({ courseId, title }) => ({ value: courseId, label: title }))
                ],
                onPick: (value) => HistoryMessage.PickedCourse({ value })
              },
              {
                key: "kind",
                label: "Show",
                value: kind,
                all: ALL,
                choices: kinds,
                onPick: (value) => HistoryMessage.PickedKind({ value })
              }
            ],
            onClear: HistoryMessage.ClearedFilters()
          }),
          HistoryList(h, {
            key: "history",
            label: "Your history",
            now,
            state,
            menuOpen: model.menuOpen,
            onMenu: (check, open) => HistoryMessage.OpenedMenu({ check, open }),
            onPick: (check) => HistoryMessage.PickedAction({ check }),
            detailsOpen: model.detailsOpen,
            onDetails: (check, open) => HistoryMessage.OpenedDetails({ check, open }),
            onClearFilters: HistoryMessage.ClearedFilters(),
            more: left > 0 ? { count: Math.min(PAGE, left), onMore: HistoryMessage.PressedMore() } : undefined
          })
        )
      )
    }
  })
  .pipe(Component.provide(Layer.mergeAll(GetHistory.layer, PlayHaptic.layer).pipe(Layer.provideMerge(ReadsLive))))
