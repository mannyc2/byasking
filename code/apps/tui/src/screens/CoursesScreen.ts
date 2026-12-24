import { readAgain } from "@tutor/client/readAgain"
import { OpenTui } from "@effect/ui-opentui"
import { focusField, Pressable, Stack } from "@tutor/design-system/tui"
import { CourseId } from "@tutor/domain"
import { CourseBrowser, CourseCard } from "@tutor/ui/corpus/tui"
import { Section } from "@tutor/ui/tui"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Router, UiSchema } from "effect/ui"
import { ScreenKeys } from "../keys.ts"
import { courseLinks } from "@tutor/client/routes"
import { TuiRoute } from "../routes.ts"
import { browserState, isOffered, ownCards, ownMatching, results } from "@tutor/client/courseCards"
import { isBroken } from "@tutor/client/failures"
import { Failure, Loading, Screen } from "./parts.ts"
import { StartForm } from "./StartForm.ts"
import { ListCourses } from "@tutor/client/reads"
import { BrowseCatalogue, GetSharedCourse } from "@tutor/client/courses"

const Message = UiSchema.TaggedEnum({
  PressedSearch: {},
  TypedQuery: { query: Schema.String },
  PressedStartOwn: {},
  Started: { courseId: CourseId },
  PressedRetry: {}
})

const ReadAgain = readAgain("ReadCoursesAgain", ListCourses, BrowseCatalogue, GetSharedCourse)

const BROWSER = "browser"

/** The learner's courses, the shared ones anyone can start, and a way to start one of their own. */
export const CoursesScreen = OpenTui.component({
  name: "CoursesScreen",
  props: Schema.Struct({ q: Schema.optional(Schema.String), start: Schema.optional(CourseId) }),
  model: Schema.Struct({
    /** What's in the search field. The address follows it a moment later, and the shared courses follow that. */
    typed: Schema.String,
    /** How many times they asked for the form that starts one of their own. */
    asks: Schema.Int
  }),
  message: Message,
  queries: {
    mine: { query: ListCourses, args: () => ({}) },
    catalogue: { query: BrowseCatalogue, args: ({ props }) => ({ query: props.q ?? "" }) },
    shared: {
      query: GetSharedCourse,
      args: ({ props }) => (props.start === undefined ? undefined : { courseId: props.start })
    }
  }
}).make({
  init: ($) => ({ typed: $.props.q ?? "", asks: 0 }),
  update: {
    PressedSearch: ($) => $.run(focusField(`${BROWSER}:search`)),
    TypedQuery: ($, { query }) => {
      const search = query === "" ? {} : { q: query }
      return $.evolve({ typed: query }).run(Router.replace(TuiRoute, TuiRoute.Courses({ search })).pipe(Command.asNoop))
    },
    PressedStartOwn: ($) => $.evolve({ asks: $.model.asks + 1 }),
    Started: ($, { courseId }) =>
      $.evolve({ asks: 0 }).run(Router.push(TuiRoute, TuiRoute.Course({ params: { courseId } })).pipe(Command.asNoop)),
    PressedRetry: ($) => $.run(ReadAgain.make())
  },
  view: (h, model) => {
    const { start } = h.props
    const { typed } = model
    const { catalogue, mine, shared } = h.queries
    if (isBroken(mine)) {
      const retry = { onRetry: Message.PressedRetry(), retrying: mine.waiting }
      return Screen(h, "Courses", Failure(h, { ...retry, cause: mine.cause, what: "your courses" }))
    }
    const read = AsyncResult.value(mine)
    if (Option.isNone(read)) return Screen(h, "Courses", Loading(h, "Loading your courses.", 6))
    const own = read.value.courses
    const matching = ownMatching(own, typed)
    const found = results(courseLinks, catalogue, own)
    const onEmit = { Started: ({ courseId }: { readonly courseId: CourseId }) => Message.Started({ courseId }) }
    return Screen(h, "Courses", [
      ScreenKeys(h, "Courses", { "/": Message.PressedSearch(), n: Message.PressedStartOwn() }),
      start !== undefined &&
        isOffered(shared, start) &&
        Section(
          h,
          { title: "Start this course" },
          StartForm(h, { key: `shared:${start}`, props: { start }, onEmit })
        ).key("offered"),
      start !== undefined &&
        shared !== undefined &&
        isBroken(shared) &&
        Section(
          h,
          { title: "Start this course" },
          Failure(h, {
            cause: shared.cause,
            what: "this course",
            onRetry: Message.PressedRetry(),
            retrying: shared.waiting
          })
        ).key("offered"),
      matching.length > 0 &&
        Section(
          h,
          { title: "Your courses" },
          Stack(h, { gap: 4 }).children(
            ownCards(courseLinks, matching).map(({ key, ...card }) =>
              CourseCard(h, { ...card, layout: "row" }).key(key)
            )
          )
        ).key("mine"),
      // Sections come and go as the learner types. With a key each, the field they type in stays the same one.
      Section(
        h,
        { title: "Courses to start" },
        isBroken(catalogue)
          ? Failure(h, {
              cause: catalogue.cause,
              what: "the shared courses",
              onRetry: Message.PressedRetry(),
              retrying: catalogue.waiting
            })
          : CourseBrowser(h, {
              key: BROWSER,
              state: browserState(catalogue, found),
              query: typed,
              count: found.length,
              courses: found,
              onQuery: (query) => Message.TypedQuery({ query }),
              start: { label: "Start your own course", onPress: Message.PressedStartOwn() }
            })
      ).key("shared"),
      // Someone with no course yet sees the form at once; anyone else opens it.
      Section(
        h,
        { title: "Start your own" },
        model.asks > 0 || own.length === 0
          ? StartForm(h, { key: "own", props: { asks: model.asks }, onEmit })
          : Pressable(h, { label: "Start your own course", shortcut: "n", onPress: Message.PressedStartOwn() })
      ).key("own")
    ])
  }
})
