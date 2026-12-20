import { OpenTui } from "@effect/ui-opentui"
import { focusField, Pressable, Stack } from "@tutor/design-system/tui"
import { CourseId } from "@tutor/domain"
import { StartCourseState } from "@tutor/ui/corpus/logic"
import { CourseBrowser, CourseCard, StartCourse } from "@tutor/ui/corpus/tui"
import { Section } from "@tutor/ui/tui"
import { Effect, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Router, UiSchema } from "effect/ui"
import { notThereYet } from "../http.ts"
import { ScreenKeys } from "../keys.ts"
import { BrowseCatalogue, GetSharedCourse, ListCourses } from "../queries.ts"
import { TuiRoute } from "../routes.ts"
import { browserState, ownCards, ownMatching, results, sharedCard } from "../views/courses.ts"
import { CopyCourse, StartOwnCourse } from "../writes.ts"
import { Failure, isBroken, Loading, Screen } from "./parts.ts"

const Message = UiSchema.TaggedEnum({
  PressedSearch: {},
  TypedQuery: { query: Schema.String },
  PressedStartOwn: {},
  TypedGoal: { goal: Schema.String },
  PressedStart: {},
  Started: { courseId: CourseId },
  FailedStart: { reason: Schema.String },
  PressedRetry: {}
})

const ReadAgain = Command.make("ReadCoursesAgain", {}, () =>
  Effect.as(
    Effect.all([ListCourses.invalidate(), BrowseCatalogue.invalidate(), GetSharedCourse.invalidate()]),
    Component.noop
  )
)

const BROWSER = "browser"
const formKey = (source: "blank" | "fromSharedLink") => `start:${source}`

const failedWords = (status: number) =>
  notThereYet(status)
    ? "Courses can't be started here yet. Ask your agent to make one with you."
    : "The course didn't start. Try again."

/** The learner's courses, the shared ones anyone can start, and a way to start one of their own. */
export const CoursesScreen = OpenTui.component({
  name: "CoursesScreen",
  props: Schema.Struct({ q: Schema.optional(Schema.String), start: Schema.optional(CourseId) }),
  model: Schema.Struct({
    /** What's in the search field. The address follows it a moment later, and the shared courses follow that. */
    typed: Schema.String,
    goal: Schema.String,
    state: StartCourseState,
    own: Schema.Boolean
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
  init: ($) => ({ typed: $.props.q ?? "", goal: "", state: StartCourseState.Empty(), own: false }),
  update: {
    PressedSearch: ($) => $.run(focusField(`${BROWSER}:search`)),
    TypedQuery: ($, { query }) => {
      const search = query === "" ? {} : { q: query }
      return $.evolve({ typed: query }).run(Router.replace(TuiRoute, TuiRoute.Courses({ search })).pipe(Command.asNoop))
    },
    PressedStartOwn: ($) => $.evolve({ own: true }).run(focusField(`${formKey("blank")}:goal`)),
    TypedGoal: ($, { goal }) =>
      $.evolve({ goal, state: goal.trim() === "" ? StartCourseState.Empty() : StartCourseState.Guessed() }),
    PressedStart: ($) => {
      if ($.model.state._tag === "Creating") return $.model
      const { start } = $.props
      const goal = $.model.goal.trim()
      if (start === undefined && goal === "") return $.model
      const started = Command.match({
        onSuccess: ({ courseId }: { readonly courseId: CourseId }) => Message.Started({ courseId }),
        onFailure: ({ status }: { readonly status: number }) => Message.FailedStart({ reason: failedWords(status) })
      })
      return $.evolve({ state: StartCourseState.Creating() }).run(
        start === undefined
          ? StartOwnCourse.make({ goal }).pipe(started)
          : CopyCourse.make({ courseId: start }).pipe(started)
      )
    },
    Started: ($, { courseId }) =>
      $.evolve({ goal: "", state: StartCourseState.Empty(), own: false }).run(
        Router.push(TuiRoute, TuiRoute.Course({ params: { courseId } })).pipe(Command.asNoop)
      ),
    FailedStart: ($, { reason }) => $.evolve({ state: StartCourseState.Failed({ reason }) }),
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
    const offered = start === undefined ? undefined : sharedCard(shared, own, start)
    const found = results(catalogue, own)
    const startForm = (source: "blank" | "fromSharedLink") =>
      StartCourse(h, {
        key: formKey(source),
        source,
        state: model.state,
        goal: model.goal,
        ...(offered === undefined ? {} : { shared: offered }),
        onGoal: (goal) => Message.TypedGoal({ goal }),
        onStart: Message.PressedStart()
      })
    return Screen(h, "Courses", [
      ScreenKeys(h, "Courses", { "/": Message.PressedSearch(), n: Message.PressedStartOwn() }),
      offered !== undefined && Section(h, { title: "Start this course" }, startForm("fromSharedLink")).key("offered"),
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
            ownCards(matching).map(({ key, ...card }) => CourseCard(h, { ...card, layout: "row" }).key(key))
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
        model.own || own.length === 0
          ? startForm("blank")
          : Pressable(h, { label: "Start your own course", shortcut: "n", onPress: Message.PressedStartOwn() })
      ).key("own")
    ])
  }
})
