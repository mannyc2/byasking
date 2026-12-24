import { Row } from "@tutor/design-system/web"
import { CourseId } from "@tutor/domain"
import { StartCourseState } from "@tutor/ui/corpus/logic"
import { CourseBrowser, CourseSearch, StartCourse } from "@tutor/ui/corpus/web"
import { byBegun } from "@tutor/ui/logic"
import { CourseRoster, Section } from "@tutor/ui/web"
import { type Cause, Effect, Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Head, Router, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute, courseLinks } from "../routes.ts"
import { browserState, ownMatching, ownRoster, results, sharedCard } from "@tutor/client/courseCards"
import { Failure, Loading, NewCourseLink, Screen } from "./parts.ts"
import { ListCourses } from "@tutor/client/reads"
import { ReadsLive } from "../services/live.ts"
import { BrowseCatalogue, CopyCourse, GetSharedCourse } from "@tutor/client/courses"

const CoursesMessage = UiSchema.TaggedEnum({
  TypedQuery: { query: Schema.String },
  PressedNew: {},
  PressedStart: {},
  Started: { courseId: CourseId },
  FailedStart: {},
  PressedRetry: {}
})

const ReadAgain = Command.make("ReadCoursesAgain", {}, () =>
  Effect.as(Effect.all([ListCourses.invalidate(), GetSharedCourse.invalidate()]), Component.noop)
)

const CoursesDefinition = Html.component({
  name: "CoursesPage",
  props: Schema.Struct({ q: Schema.optional(Schema.String), start: Schema.optional(CourseId) }),
  model: Schema.Struct({ state: StartCourseState }),
  message: CoursesMessage,
  queries: {
    mine: { query: ListCourses, args: () => ({}) },
    catalogue: { query: BrowseCatalogue, args: ({ props }) => ({ query: props.q ?? "" }) },
    shared: {
      query: GetSharedCourse,
      args: ({ props }) => (props.start === undefined ? undefined : { courseId: props.start })
    }
  }
})

/** The learner's courses and the shared ones they could start, or the one shared course a link offers. */
export const CoursesPage = CoursesDefinition.make({
  init: () => ({ state: StartCourseState.Empty() }),
  update: {
    TypedQuery: ($, { query }) => {
      const search = query === "" ? {} : { q: query }
      return $.run(Router.replace(AppRoute, AppRoute.Courses({ search })).pipe(Command.asNoop))
    },
    PressedNew: ($) => $.run(Router.push(AppRoute, AppRoute.NewCourse()).pipe(Command.asNoop)),
    PressedStart: ($) => {
      const { start } = $.props
      if ($.model.state._tag === "Creating" || start === undefined) return $.model
      return $.evolve({ state: StartCourseState.Creating() }).run(
        CopyCourse.make({ courseId: start }).pipe(
          Command.match({
            onSuccess: ({ courseId }) => CoursesMessage.Started({ courseId }),
            onFailure: () => CoursesMessage.FailedStart()
          })
        )
      )
    },
    Started: ($, { courseId }) =>
      $.evolve({ state: StartCourseState.Empty() }).run(
        Router.push(AppRoute, AppRoute.Course({ params: { courseId } })).pipe(Command.asNoop)
      ),
    FailedStart: ($) => $.evolve({ state: StartCourseState.Failed({ reason: "Try again." }) }),
    PressedRetry: ($) => $.run(ReadAgain.make())
  },
  head: ({ props }) => [Head.title(props.start === undefined ? "Courses" : "Start this course")],
  view: (h, model) => {
    const { q = "", start } = h.props
    const { catalogue, mine, shared } = h.queries
    const failure = (cause: Cause.Cause<unknown>, what: string, retrying: boolean) =>
      Failure(h, {
        cause,
        what,
        retrying,
        returnTo: AppRoute.Courses.href({ search: { q, start } }),
        onRetry: CoursesMessage.PressedRetry()
      })
    if (AsyncResult.isFailure(mine)) {
      return Screen(h, "Courses")(failure(mine.cause, "your courses", mine.waiting))
    }
    if (!AsyncResult.isSuccess(mine)) return Screen(h, "Courses")(Loading(h, "Loading your courses.", 6))
    const own = mine.value.courses
    // One course to decide on has the page to itself.
    if (start !== undefined) {
      const back = { label: "Courses", href: AppRoute.Courses.href() }
      const offered = sharedCard(courseLinks, shared, own, start)
      return Screen(h, { title: "Start this course", back })(
        offered !== undefined
          ? StartCourse(h, {
              key: "start",
              source: "fromSharedLink",
              state: model.state,
              goal: "",
              shared: offered,
              // A shared course has nothing to ask, so this is never sent.
              onGoal: () => CoursesMessage.PressedRetry(),
              onStart: CoursesMessage.PressedStart()
            })
          : AsyncResult.isFailure(shared)
            ? failure(shared.cause, "this course", shared.waiting)
            : Loading(h, "Loading this course.", 6)
      )
    }
    const matching = ownMatching(own, q)
    const { begun, fresh } = byBegun(ownRoster(courseLinks, matching))
    const found = results(courseLinks, catalogue, own, { hideOwn: true })
    const state = browserState(catalogue, found)
    // Nothing more to start is only worth saying when nothing of the learner's own matched either.
    const shows = state !== "empty" || matching.length === 0
    const search = { key: "browser", query: q, onQuery: (query: string) => CoursesMessage.TypedQuery({ query }) }
    const tools = Row(h, { gap: 2, wrap: true }).children(CourseSearch(h, search), NewCourseLink(h))
    return Screen(
      h,
      "Courses",
      tools
    )(
      matching.length > 0 &&
        Section(
          h,
          { title: "Your courses" },
          CourseRoster(h, { label: "Your courses", layout: "progress", courses: [...begun, ...fresh] })
        ),
      shows &&
        Section(
          h,
          { title: "Courses to start" },
          CourseBrowser(h, {
            ...search,
            state,
            count: found.length,
            courses: found,
            start: { label: "New course", onPress: CoursesMessage.PressedNew() }
          })
        )
    )
  }
}).pipe(
  Component.provide(
    Layer.mergeAll(BrowseCatalogue.layer, GetSharedCourse.layer, CopyCourse.layer).pipe(Layer.provideMerge(ReadsLive))
  )
)
