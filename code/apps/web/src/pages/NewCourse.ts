import { CourseId } from "@tutor/domain"
import { GOAL_QUESTION } from "@tutor/ui/corpus/logic"
import { Schema } from "effect"
import { Command, Head, Router, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { Screen } from "./parts.ts"
import { StartForm } from "./StartForm.ts"

const NewCourseMessage = UiSchema.TaggedEnum({ Started: { courseId: CourseId } })

const HEADER = {
  title: GOAL_QUESTION,
  description: "A subject, a book, or something you want to be able to do. The tutor makes a course of it.",
  back: { label: "Courses", href: AppRoute.Courses.href() }
} as const

/** A course of the learner's own, from one question. It has the page to itself, and opens the course it made. */
export const NewCoursePage = Html.component({
  name: "NewCoursePage",
  model: Schema.Struct({}),
  message: NewCourseMessage
}).make({
  init: () => ({}),
  update: {
    Started: ($, { courseId }) =>
      $.run(Router.replace(AppRoute, AppRoute.Course({ params: { courseId } })).pipe(Command.asNoop))
  },
  head: () => [Head.title("New course")],
  view: (h) =>
    Screen(
      h,
      HEADER
    )(
      StartForm(h, {
        key: "start",
        props: {},
        onEmit: { Started: ({ courseId }) => NewCourseMessage.Started({ courseId }) }
      })
    )
})
