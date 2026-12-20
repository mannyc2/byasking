import { OpenTui } from "@effect/ui-opentui"
import { Stack } from "@tutor/design-system/tui"
import { CourseId, SkillId } from "@tutor/domain"
import type { HistoryState } from "@tutor/ui/dashboard/logic"
import { FilterBar, HistoryList } from "@tutor/ui/dashboard/tui"
import { Effect, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Router, UiSchema } from "effect/ui"
import { GetHistory, ListCourses } from "../queries.ts"
import { HistoryKind, TuiRoute } from "../routes.ts"
import { checkPlace, filteredHistory } from "../views/history.ts"
import { Failure, isBroken, Screen } from "./parts.ts"

/** Entries shown at first, and added by each press of "Show more". */
const PAGE = 50

const Message = UiSchema.TaggedEnum({
  PickedCourse: { value: Schema.String },
  PickedKind: { value: Schema.String },
  ClearedFilters: {},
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

const HistoryDefinition = OpenTui.component({
  name: "HistoryScreen",
  props: Schema.Struct({
    course: Schema.optional(CourseId),
    kind: HistoryKind,
    now: Schema.DateTimeZoned
  }),
  model: Schema.Struct({
    shown: Schema.Int,
    menuOpen: Schema.NullOr(Schema.String),
    detailsOpen: Schema.NullOr(Schema.String)
  }),
  message: Message,
  queries: {
    courses: { query: ListCourses, args: () => ({}) },
    history: { query: GetHistory, args: () => ({}) }
  }
})

/** The filters go in the address, so going back to the screen keeps them. */
const filterTo = (course: CourseId | undefined, kind: HistoryKind) =>
  Router.replace(TuiRoute, TuiRoute.History({ search: course === undefined ? { kind } : { course, kind } })).pipe(
    Command.asNoop
  )

const ReadAgain = Command.make("ReadHistoryAgain", {}, () =>
  Effect.as(Effect.all([GetHistory.invalidate(), ListCourses.invalidate()]), Component.noop)
)

/** Everything the learner and their agents did, a day at a time, filtered by course and by kind. */
export const HistoryScreen = HistoryDefinition.make({
  init: () => ({ shown: PAGE, menuOpen: null, detailsOpen: null }),
  update: {
    PickedCourse: ($, { value }) =>
      $.evolve({ shown: PAGE }).run(filterTo(isCourse(value) && value !== ALL ? value : undefined, $.props.kind)),
    PickedKind: ($, { value }) => $.evolve({ shown: PAGE }).run(filterTo($.props.course, isKind(value) ? value : ALL)),
    ClearedFilters: ($) => $.evolve({ shown: PAGE }).run(filterTo(undefined, ALL)),
    OpenedMenu: ($, { check, open }) => $.evolve({ menuOpen: open ? check : null }),
    OpenedDetails: ($, { check, open }) => $.evolve({ detailsOpen: open ? check : null }),
    // A grade is changed or removed on its skill's page, beside the level it counts towards.
    PickedAction: ($, { check }) => {
      const { history } = $.queries
      const place = checkPlace(
        Option.getOrElse(AsyncResult.value(history), () => []),
        check
      )
      if (place === undefined) return $.evolve({ menuOpen: null })
      const route = TuiRoute.Skill({ params: { courseId: place.courseId, skillId: SkillId.make(place.skillId) } })
      return $.evolve({ menuOpen: null }).run(Router.push(TuiRoute, route).pipe(Command.asNoop))
    },
    PressedMore: ($) => $.evolve({ shown: $.model.shown + PAGE }),
    PressedRetry: ($) => $.run(ReadAgain.make())
  },
  view: (h, model) => {
    const { course, kind, now } = h.props
    const { courses, history } = h.queries
    if (isBroken(history)) {
      const retry = { onRetry: Message.PressedRetry(), retrying: history.waiting }
      return Screen(h, "History", Failure(h, { ...retry, cause: history.cause, what: "your history" }))
    }
    const events = Option.getOrUndefined(AsyncResult.value(history))
    const filtered = course !== undefined || kind !== ALL
    const entries = events === undefined ? [] : filteredHistory(events, { course, kind })
    const shownEntries = entries.slice(0, model.shown)
    const state: HistoryState =
      events === undefined
        ? { _tag: "Loading" }
        : entries.length === 0
          ? { _tag: "Empty", filtered }
          : { _tag: "Ready", entries: shownEntries }
    const titles = Option.getOrUndefined(AsyncResult.value(courses))?.courses ?? []
    return Screen(
      h,
      "History",
      Stack(h, { gap: 6 }).children(
        FilterBar(h, {
          key: "filters",
          label: "Filter your history",
          layout: "row",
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
              onPick: (value) => Message.PickedCourse({ value })
            },
            {
              key: "kind",
              label: "Show",
              value: kind,
              all: ALL,
              choices: kinds,
              onPick: (value) => Message.PickedKind({ value })
            }
          ],
          onClear: Message.ClearedFilters()
        }),
        HistoryList(h, {
          key: "history",
          label: "Your history",
          now,
          state,
          menuOpen: model.menuOpen,
          onMenu: (check, open) => Message.OpenedMenu({ check, open }),
          onPick: (check) => Message.PickedAction({ check }),
          detailsOpen: model.detailsOpen,
          onDetails: (check, open) => Message.OpenedDetails({ check, open }),
          onClearFilters: Message.ClearedFilters(),
          more:
            entries.length > model.shown
              ? { count: Math.min(PAGE, entries.length - model.shown), onMore: Message.PressedMore() }
              : undefined
        })
      )
    )
  }
})
