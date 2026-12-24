import { readAgain } from "@tutor/client/readAgain"
import { Row } from "@tutor/design-system/web"
import { CourseId } from "@tutor/domain"
import { CourseBrowser, CourseSearch } from "@tutor/ui/corpus/web"
import { byBegun } from "@tutor/ui/logic"
import { CourseRoster, Section } from "@tutor/ui/web"
import { type Cause, Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Head, Router, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { courseLinks } from "@tutor/client/routes"
import { AppRoute } from "../routes.ts"
import { browserState, isOffered, ownMatching, ownRoster, results } from "@tutor/client/courseCards"
import { Failure, Loading, NewCourseLink, Screen } from "./parts.ts"
import { ListCourses } from "@tutor/client/reads"
import { ReadsLive } from "../services/live.ts"
import { BrowseCatalogue, CatalogueLive, GetSharedCourse } from "@tutor/client/courses"
import { StartForm } from "./StartForm.ts"

const CoursesMessage = UiSchema.TaggedEnum({
  TypedQuery: { query: Schema.String },
  PressedNew: {},
  Started: { courseId: CourseId },
  PressedRetry: {}
})

const ReadAgain = readAgain("ReadCoursesAgain", ListCourses, GetSharedCourse)

const CoursesDefinition = Html.component({
  name: "CoursesPage",
  props: Schema.Struct({ q: Schema.optional(Schema.String), start: Schema.optional(CourseId) }),
  model: Schema.Struct({}),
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
  init: () => ({}),
  update: {
    TypedQuery: ($, { query }) => {
      const search = query === "" ? {} : { q: query }
      return $.run(Router.replace(AppRoute, AppRoute.Courses({ search })).pipe(Command.asNoop))
    },
    PressedNew: ($) => $.run(Router.push(AppRoute, AppRoute.NewCourse()).pipe(Command.asNoop)),
    Started: ($, { courseId }) =>
      $.run(Router.push(AppRoute, AppRoute.Course({ params: { courseId } })).pipe(Command.asNoop)),
    PressedRetry: ($) => $.run(ReadAgain.make())
  },
  head: ({ props }) => [Head.title(props.start === undefined ? "Courses" : "Start this course")],
  view: (h) => {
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
      return Screen(h, { title: "Start this course", back })(
        isOffered(shared, start)
          ? StartForm(h, {
              key: `start:${start}`,
              props: { start },
              onEmit: { Started: ({ courseId }) => CoursesMessage.Started({ courseId }) }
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
}).pipe(Component.provide(CatalogueLive.pipe(Layer.provideMerge(ReadsLive))))
