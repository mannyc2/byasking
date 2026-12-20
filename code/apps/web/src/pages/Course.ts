import { NavLink, Text } from "@tutor/design-system/web"
import { CourseId } from "@tutor/domain"
import { Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Component, Head, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { GetCourse, ReadsLive } from "../services/queries.ts"
import { Failure, Loading, Page, SkillList } from "./parts.ts"

/** One course: its skills, and the way to its session. */
export const CoursePage = Html.component({
  name: "CoursePage",
  props: Schema.Struct({ courseId: CourseId }),
  model: Schema.Struct({}),
  message: UiSchema.TaggedEnum({}),
  queries: { course: { query: GetCourse, args: ({ props }) => ({ courseId: props.courseId }) } }
})
  .make({
    init: () => ({}),
    update: {},
    head: ({ queries }) => [Head.title(AsyncResult.isSuccess(queries.course) ? queries.course.value.title : "Course")],
    view: (h) => {
      const params = { courseId: h.props.courseId }
      return AsyncResult.match(h.queries.course, {
        onInitial: () => Page(h, "Course")(Loading(h, "Loading this course.")),
        onFailure: ({ cause }) =>
          Page(h, "Course")(Failure(h, { cause, what: "this course", returnTo: AppRoute.Course.href({ params }) })),
        onSuccess: ({ value: course }) =>
          Page(h, course.title)(
            course.nextSkill !== null && Text(h).children(`Next: ${course.nextSkill.name}`),
            NavLink(h, { label: "Follow the session", href: AppRoute.Session.href({ params }) }),
            SkillList(h, course.skills)
          )
      })
    }
  })
  .pipe(Component.provide(ReadsLive))
