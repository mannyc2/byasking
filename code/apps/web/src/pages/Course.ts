import { ChoiceGroup, NavLink, Stack } from "@tutor/design-system/web"
import { CourseId } from "@tutor/domain"
import { CourseHeader, SkillMap } from "@tutor/ui/dashboard/web"
import { EmptyState, Section } from "@tutor/ui/web"
import { Effect, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Head, Router, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { GetCourse, ReadsLive } from "../services/queries.ts"
import { courseMap } from "../services/skillView.ts"
import { Failure, Loading, Screen } from "./parts.ts"

const MapLayout = Schema.Literals(["graph", "outline"])
type MapLayout = typeof MapLayout.Type

const CourseMessage = UiSchema.TaggedEnum({
  PressedStart: {},
  PickedLayout: { layout: MapLayout },
  PressedRetry: {}
})

const ReadAgain = Command.make("ReadCourseAgain", {}, () => Effect.as(GetCourse.invalidate(), Component.noop))

const layouts = [
  { value: "graph", label: "Map" },
  { value: "outline", label: "List" }
] as const

const CourseDefinition = Html.component({
  name: "CoursePage",
  props: Schema.Struct({
    courseId: CourseId,
    /** The learner's time, in this browser's zone. `null` while the app is still opening. */
    now: Schema.NullOr(Schema.DateTimeZoned),
    /** A phone's width, where the map is always a list. */
    narrow: Schema.Boolean
  }),
  /** `null` until the learner picks: a map on a wide screen. */
  model: Schema.Struct({ layout: Schema.NullOr(MapLayout) }),
  message: CourseMessage,
  queries: { course: { query: GetCourse, args: ({ props }) => ({ courseId: props.courseId }) } }
})

/** One course: where the learner is in each skill, the order they build on each other, and the way into a session. */
export const CoursePage = CourseDefinition.make({
  init: () => ({ layout: null }),
  update: {
    PressedStart: ($) =>
      $.run(Router.push(AppRoute, AppRoute.Session({ params: { courseId: $.props.courseId } })).pipe(Command.asNoop)),
    PickedLayout: ($, { layout }) => $.evolve({ layout }),
    PressedRetry: ($) => $.run(ReadAgain.make())
  },
  head: ({ queries }) => [Head.title(AsyncResult.isSuccess(queries.course) ? queries.course.value.title : "Course")],
  view: (h, model) => {
    const { courseId, narrow, now } = h.props
    const here = AppRoute.Course.href({ params: { courseId } })
    const back = { label: "Today", href: AppRoute.Today.href() }
    return AsyncResult.match(h.queries.course, {
      onInitial: () => Screen(h, { title: "Course", back })(Loading(h, "Loading this course.", 6)),
      onFailure: ({ cause, waiting }) =>
        Screen(h, { title: "Course", back })(
          Failure(h, {
            cause,
            what: "this course",
            returnTo: here,
            onRetry: CourseMessage.PressedRetry(),
            retrying: waiting
          })
        ),
      onSuccess: ({ value: course }) => {
        const layout: MapLayout = narrow ? "outline" : (model.layout ?? "graph")
        const map = now === null ? undefined : courseMap(course, now)
        return Stack(h, { gap: 8 }).children(
          CourseHeader(h, {
            title: course.title,
            ...(course.nextSkill === null ? {} : { description: `Next up: ${course.nextSkill.name}.` }),
            viewer: "owner",
            owner: "You",
            visibility: "private",
            version: course.version,
            back,
            onStart: CourseMessage.PressedStart()
          }),
          // Every course listed here is the learner's own, so each can be changed in the studio.
          NavLink(h, { label: "Edit in Studio", href: AppRoute.StudioCourse.href({ params: { courseId } }) }),
          Section(
            h,
            { title: "Skills" },
            course.skills.length === 0
              ? EmptyState(h, {
                  title: "No skills yet",
                  body: "Ask your agent to add the skills this course should teach. They show here once it has."
                })
              : map === undefined
                ? Loading(h, "Drawing the skill map.", 6)
                : Stack(h, { gap: 4 }).children(
                    !narrow &&
                      ChoiceGroup(h, {
                        key: "layout",
                        label: "Show the skills as",
                        layout: "segmented",
                        value: layout,
                        choices: layouts,
                        onPick: (picked) => CourseMessage.PickedLayout({ layout: picked })
                      }),
                    now !== null &&
                      SkillMap(h, {
                        key: "map",
                        label: `Skills in ${course.title}`,
                        layout,
                        mode: "view",
                        now,
                        ...map
                      })
                  )
          )
        )
      }
    })
  }
}).pipe(Component.provide(ReadsLive))
