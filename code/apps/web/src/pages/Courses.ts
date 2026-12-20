import { NavLink, Pressable, Stack } from "@tutor/design-system/web"
import { CourseId } from "@tutor/domain"
import { type CourseResult, StartCourseState } from "@tutor/ui/corpus/logic"
import { CourseBrowser, CourseCard, StartCourse } from "@tutor/ui/corpus/web"
import { Section } from "@tutor/ui/web"
import { Effect, Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Head, Router, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { BrowseCatalogue, CopyCourse, GetSharedCourse, StartOwnCourse } from "../services/catalogue.ts"
import { ListCourses, ReadsLive } from "../services/queries.ts"
import { Failure, Loading, Screen } from "./parts.ts"
import { browserState, ownCards, results, sharedCard } from "../services/coursesView.ts"
import { notThereYet } from "../services/http.ts"

const CoursesMessage = UiSchema.TaggedEnum({
  TypedQuery: { query: Schema.String },
  PressedStartOwn: {},
  TypedGoal: { goal: Schema.String },
  PressedStart: {},
  Started: { courseId: CourseId },
  FailedStart: { reason: Schema.String },
  PressedRetry: {}
})

const ReadAgain = Command.make("ReadCoursesAgain", {}, () => Effect.as(ListCourses.invalidate(), Component.noop))

const CoursesDefinition = Html.component({
  name: "CoursesPage",
  props: Schema.Struct({ q: Schema.optional(Schema.String), start: Schema.optional(CourseId) }),
  model: Schema.Struct({ goal: Schema.String, state: StartCourseState, own: Schema.Boolean }),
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

const failedWords = (status: number) =>
  notThereYet(status)
    ? "Courses can't be started here yet. Ask your agent to make one with you."
    : "The course didn't start. Try again."

/** The learner's courses, the shared ones anyone can start, and a way to start one of their own. */
export const CoursesPage = CoursesDefinition.make({
  init: () => ({ goal: "", state: StartCourseState.Empty(), own: false }),
  update: {
    TypedQuery: ($, { query }) => {
      const search = query === "" ? {} : { q: query }
      return $.run(Router.replace(AppRoute, AppRoute.Courses({ search })).pipe(Command.asNoop))
    },
    PressedStartOwn: ($) => $.evolve({ own: true }),
    TypedGoal: ($, { goal }) =>
      $.evolve({ goal, state: goal.trim() === "" ? StartCourseState.Empty() : StartCourseState.Guessed() }),
    PressedStart: ($) => {
      if ($.model.state._tag === "Creating") return $.model
      const { start } = $.props
      const goal = $.model.goal.trim()
      if (start === undefined && goal === "") return $.model
      const started = Command.match({
        onSuccess: ({ courseId }: { readonly courseId: CourseId }) => CoursesMessage.Started({ courseId }),
        onFailure: ({ status }: { readonly status: number }) =>
          CoursesMessage.FailedStart({ reason: failedWords(status) })
      })
      return $.evolve({ state: StartCourseState.Creating() }).run(
        start === undefined
          ? StartOwnCourse.make({ goal }).pipe(started)
          : CopyCourse.make({ courseId: start }).pipe(started)
      )
    },
    Started: ($, { courseId }) =>
      $.evolve({ goal: "", state: StartCourseState.Empty(), own: false }).run(
        Router.push(AppRoute, AppRoute.Course({ params: { courseId } })).pipe(Command.asNoop)
      ),
    FailedStart: ($, { reason }) => $.evolve({ state: StartCourseState.Failed({ reason }) }),
    PressedRetry: ($) => $.run(ReadAgain.make())
  },
  head: () => [Head.title("Courses")],
  view: (h, model) => {
    const { q = "", start } = h.props
    const { catalogue, mine, shared } = h.queries
    if (AsyncResult.isFailure(mine)) {
      const { cause, waiting } = mine
      return Screen(
        h,
        "Courses"
      )(
        Failure(h, {
          cause,
          what: "your courses",
          returnTo: AppRoute.Courses.href({ search: { q } }),
          onRetry: CoursesMessage.PressedRetry(),
          retrying: waiting
        })
      )
    }
    if (!AsyncResult.isSuccess(mine)) return Screen(h, "Courses")(Loading(h, "Loading your courses.", 6))
    const own = mine.value.courses
    const offered = start === undefined ? undefined : sharedCard(shared, own, start)
    const startForm = (source: "blank" | "fromSharedLink") =>
      StartCourse(h, {
        key: `start:${source}`,
        source,
        state: model.state,
        goal: model.goal,
        ...(offered === undefined ? {} : { shared: offered }),
        onGoal: (goal) => CoursesMessage.TypedGoal({ goal }),
        onStart: CoursesMessage.PressedStart()
      })
    const found: ReadonlyArray<CourseResult> = results(catalogue, own, q)
    return Screen(h, "Courses")(
      offered !== undefined && Section(h, { title: "Start this course" }, startForm("fromSharedLink")),
      own.length > 0 &&
        Section(
          h,
          { title: "Your courses" },
          Stack(h, { gap: 4 }).children(
            ownCards(own).map(({ key, ...card }) =>
              h.div
                .key(key)
                .class("w-own")
                .children(
                  CourseCard(h, { ...card, layout: "row" }),
                  NavLink(h, {
                    label: "Edit in Studio",
                    href: AppRoute.StudioCourse.href({ params: { courseId: CourseId.make(key) } })
                  }).attr("aria-label", `Edit ${card.title} in Studio`)
                )
            )
          )
        ),
      Section(
        h,
        { title: "Courses to start" },
        CourseBrowser(h, {
          key: "browser",
          state: browserState(catalogue, found),
          query: q,
          count: found.length,
          courses: found,
          onQuery: (query) => CoursesMessage.TypedQuery({ query }),
          start: { label: "Start your own course", onPress: CoursesMessage.PressedStartOwn() }
        })
      ),
      // Someone with no course yet sees the form at once; anyone else opens it.
      Section(
        h,
        { title: "Start your own" },
        model.own || own.length === 0
          ? startForm("blank")
          : Pressable(h, { label: "Start your own course", onPress: CoursesMessage.PressedStartOwn() })
      )
    )
  }
}).pipe(
  Component.provide(
    Layer.mergeAll(BrowseCatalogue.layer, GetSharedCourse.layer, StartOwnCourse.layer, CopyCourse.layer).pipe(
      Layer.provideMerge(ReadsLive)
    )
  )
)
