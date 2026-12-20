import { Stack } from "@tutor/design-system/web"
import { CourseId, SkillId } from "@tutor/domain"
import type { HistoryState } from "@tutor/ui/dashboard/logic"
import { FilterBar, HistoryList } from "@tutor/ui/dashboard/web"
import { Effect, Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Head, Router, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute, HistoryKind } from "../routes.ts"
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
  PressedRetry: {}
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

const HistoryDefinition = Html.component({
  name: "HistoryPage",
  props: Schema.Struct({
    course: Schema.optional(CourseId),
    kind: HistoryKind,
    now: Schema.NullOr(Schema.DateTimeZoned),
    narrow: Schema.Boolean
  }),
  model: Schema.Struct({
    shown: Schema.Int,
    sheet: Schema.Boolean,
    menuOpen: Schema.NullOr(Schema.String),
    detailsOpen: Schema.NullOr(Schema.String)
  }),
  message: HistoryMessage,
  queries: {
    courses: { query: ListCourses, args: () => ({}) },
    history: { query: GetHistory, args: () => ({}) }
  }
})

/** The filters go in the address, so a link or a reload keeps them. */
const filterTo = (course: CourseId | undefined, kind: HistoryKind) =>
  Router.replace(AppRoute, AppRoute.History({ search: course === undefined ? { kind } : { course, kind } })).pipe(
    Command.asNoop
  )

const ReadAgain = Command.make("ReadHistoryAgain", {}, () =>
  Effect.as(Effect.all([GetHistory.invalidate(), ListCourses.invalidate()]), Component.noop)
)

/** Everything the learner and their agents did, a day at a time, filtered by course and by kind. */
export const HistoryPage = HistoryDefinition.make({
  init: () => ({ shown: PAGE, sheet: false, menuOpen: null, detailsOpen: null }),
  update: {
    PickedCourse: ($, { value }) =>
      $.evolve({ shown: PAGE }).run(filterTo(isCourse(value) && value !== ALL ? value : undefined, $.props.kind)),
    PickedKind: ($, { value }) => $.evolve({ shown: PAGE }).run(filterTo($.props.course, isKind(value) ? value : ALL)),
    ClearedFilters: ($) => $.evolve({ shown: PAGE, sheet: false }).run(filterTo(undefined, ALL)),
    ToggledSheet: ($, { open }) => $.evolve({ sheet: open }),
    OpenedMenu: ($, { check, open }) => $.evolve({ menuOpen: open ? check : null }),
    OpenedDetails: ($, { check, open }) => $.evolve({ detailsOpen: open ? check : null }),
    // A grade is changed or removed on its skill's page, beside the level it counts towards.
    PickedAction: ($, { check }) => {
      const { history } = $.queries
      const place = AsyncResult.isSuccess(history) ? checkPlace(history.value, check) : undefined
      if (place === undefined) return $.evolve({ menuOpen: null })
      const route = AppRoute.Skill({ params: { courseId: place.courseId, skillId: SkillId.make(place.skillId) } })
      return $.evolve({ menuOpen: null }).run(Router.push(AppRoute, route).pipe(Command.asNoop))
    },
    PressedMore: ($) => $.evolve({ shown: $.model.shown + PAGE }),
    PressedRetry: ($) => $.run(ReadAgain.make())
  },
  head: () => [Head.title("History")],
  view: (h, model) => {
    const { course, kind, narrow, now } = h.props
    const { courses, history } = h.queries
    const search = course === undefined ? { kind } : { course, kind }
    const here = AppRoute.History.href({ search })
    if (AsyncResult.isFailure(history)) {
      const { cause, waiting } = history
      return Screen(
        h,
        "History"
      )(
        Failure(h, {
          cause,
          what: "your history",
          returnTo: here,
          onRetry: HistoryMessage.PressedRetry(),
          retrying: waiting
        })
      )
    }
    if (now === null) return Screen(h, "History")(Loading(h, "Loading your history.", 8))
    const filtered = course !== undefined || kind !== ALL
    const entries = AsyncResult.isSuccess(history) ? filteredHistory(history.value, { course, kind }) : []
    const shownEntries = entries.slice(0, model.shown)
    const state: HistoryState = !AsyncResult.isSuccess(history)
      ? { _tag: "Loading" }
      : entries.length === 0
        ? { _tag: "Empty", filtered }
        : { _tag: "Ready", entries: shownEntries }
    const titles = AsyncResult.isSuccess(courses) ? courses.value.courses : []
    return Screen(
      h,
      "History"
    )(
      Stack(h, { gap: 6 }).children(
        FilterBar(h, {
          key: "filters",
          label: "Filter your history",
          layout: narrow ? "sheet" : "row",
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
          more:
            entries.length > model.shown
              ? { count: Math.min(PAGE, entries.length - model.shown), onMore: HistoryMessage.PressedMore() }
              : undefined
        })
      )
    )
  }
}).pipe(Component.provide(GetHistory.layer.pipe(Layer.provideMerge(ReadsLive))))
