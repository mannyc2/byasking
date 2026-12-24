/** Every session a day at a time, filtered by course and by result: the History screen without its view. */
import { filteredSessions, HistoryKind } from "@tutor/core/learner/history"
import type { CourseList } from "@tutor/core/capabilities/courses"
import { CourseId, type EventRecord } from "@tutor/domain"
import type { HistoryState } from "@tutor/ui/dashboard/logic"
import { type DateTime, Effect, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import type { CourseLinks } from "./courseCards.ts"
import { GetHistory, ListCourses } from "./reads.ts"

/** Sessions shown at first, and added by each press of "Show more". */
const PAGE = 20

export const HistoryMessage = UiSchema.TaggedEnum({
  PickedCourse: { value: Schema.String },
  PickedKind: { value: Schema.String },
  ClearedFilters: {},
  PressedMore: {},
  PressedRetry: {}
})
type HistoryMessage = typeof HistoryMessage.Type

const kinds: ReadonlyArray<{ readonly value: HistoryKind; readonly label: string }> = [
  { value: "all", label: "All results" },
  { value: "correct", label: "Correct" },
  { value: "partial", label: "Partly right" },
  { value: "wrong", label: "Wrong" }
]

const ALL = "all"
const isKind = Schema.is(HistoryKind)
const isCourse = Schema.is(CourseId)

/** The filters, as the address keeps them. */
interface Filters {
  readonly course?: CourseId | undefined
  readonly kind: HistoryKind
}

/** The filters after a pick. The host puts them in the address, so a link or a reload keeps them. */
export const filtersAfter = ({ course, kind }: Filters, message: HistoryMessage): Filters => {
  const picked =
    message._tag === "PickedCourse"
      ? { course: isCourse(message.value) && message.value !== ALL ? message.value : undefined, kind }
      : message._tag === "PickedKind"
        ? { course, kind: isKind(message.value) ? message.value : ALL }
        : { course: undefined, kind: ALL as HistoryKind }
  return picked.course === undefined ? { kind: picked.kind } : picked
}

const readAgain = Effect.all([GetHistory.invalidate(), ListCourses.invalidate()])
const ReadAgain = Command.make("ReadHistoryAgain", {}, () => Effect.as(readAgain, Component.noop))

export const HistoryLogic = Component.define({
  name: "HistoryScreen",
  props: Schema.Struct({
    course: Schema.optional(CourseId),
    kind: HistoryKind,
    now: Schema.NullOr(Schema.DateTimeZoned)
  }),
  model: Schema.Struct({ shown: Schema.Int }),
  message: HistoryMessage,
  queries: {
    courses: { query: ListCourses, args: () => ({}) },
    history: { query: GetHistory, args: () => ({}) }
  }
}).logic({
  init: () => ({ shown: PAGE }),
  update: {
    PickedCourse: ($) => $.evolve({ shown: PAGE }),
    PickedKind: ($) => $.evolve({ shown: PAGE }),
    ClearedFilters: ($) => $.evolve({ shown: PAGE }),
    PressedMore: ($) => $.evolve({ shown: $.model.shown + PAGE }),
    PressedRetry: ($) => $.run(ReadAgain.make())
  }
})

/** The filters and the list, as the props of the parts that draw them. */
export const historyParts = (
  to: CourseLinks,
  { shown }: { readonly shown: number },
  { course, kind, now }: Filters & { readonly now: DateTime.Zoned },
  reads: {
    readonly courses: AsyncResult.AsyncResult<CourseList, unknown>
    readonly history: AsyncResult.AsyncResult<ReadonlyArray<EventRecord>, unknown>
  }
) => {
  const events = Option.getOrUndefined(AsyncResult.value(reads.history))
  const titles = Option.getOrUndefined(AsyncResult.value(reads.courses))?.courses ?? []
  const sessions = filteredSessions(events ?? [], { course, kind }).map(({ courseId, skills, ...session }) => ({
    ...session,
    // Each skill with the way to its page.
    skills: skills.map(({ skillId, ...skill }) => ({ ...skill, key: skillId, href: to.skill({ courseId, skillId }) }))
  }))
  const state: HistoryState =
    events === undefined
      ? { _tag: "Loading" }
      : sessions.length === 0
        ? { _tag: "Empty", filtered: course !== undefined || kind !== ALL }
        : { _tag: "Ready", sessions: sessions.slice(0, shown) }
  const left = sessions.length - shown
  return {
    filters: {
      key: "filters",
      label: "Filter your history",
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
          onPick: (value: string) => HistoryMessage.PickedCourse({ value })
        },
        {
          key: "kind",
          label: "Result",
          value: kind,
          all: ALL,
          choices: kinds,
          onPick: (value: string) => HistoryMessage.PickedKind({ value })
        }
      ],
      onClear: HistoryMessage.ClearedFilters()
    },
    list: {
      label: "Your history",
      now,
      state,
      onClearFilters: HistoryMessage.ClearedFilters(),
      more: left > 0 ? { count: Math.min(PAGE, left), onMore: HistoryMessage.PressedMore() } : undefined
    }
  }
}
