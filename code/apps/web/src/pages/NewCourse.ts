import { CourseId } from "@tutor/domain"
import { GOAL_QUESTION, StartCourseState } from "@tutor/ui/corpus/logic"
import { StartCourse } from "@tutor/ui/corpus/web"
import { Layer, Schema } from "effect"
import { Command, Component, Head, Router, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { Screen } from "./parts.ts"
import { ReadsLive } from "../services/live.ts"
import { StartOwnCourse } from "@tutor/client/courses"

const NewCourseMessage = UiSchema.TaggedEnum({
  TypedGoal: { goal: Schema.String },
  PressedStart: {},
  Started: { courseId: CourseId },
  FailedStart: {}
})

const HEADER = {
  title: GOAL_QUESTION,
  description: "A subject, a book, or something you want to be able to do. The tutor makes a course of it.",
  back: { label: "Courses", href: AppRoute.Courses.href() }
} as const

/** A course of the learner's own, from one question. It has the page to itself, and opens the course it made. */
export const NewCoursePage = Html.component({
  name: "NewCoursePage",
  model: Schema.Struct({ goal: Schema.String, state: StartCourseState }),
  message: NewCourseMessage
})
  .make({
    init: () => ({ goal: "", state: StartCourseState.Empty() }),
    update: {
      TypedGoal: ($, { goal }) =>
        $.evolve({ goal, state: goal.trim() === "" ? StartCourseState.Empty() : StartCourseState.Guessed() }),
      PressedStart: ($) => {
        const goal = $.model.goal.trim()
        if ($.model.state._tag === "Creating" || goal === "") return $.model
        return $.evolve({ state: StartCourseState.Creating() }).run(
          StartOwnCourse.make({ goal }).pipe(
            Command.match({
              onSuccess: ({ courseId }) => NewCourseMessage.Started({ courseId }),
              onFailure: () => NewCourseMessage.FailedStart()
            })
          )
        )
      },
      Started: ($, { courseId }) =>
        $.run(Router.replace(AppRoute, AppRoute.Course({ params: { courseId } })).pipe(Command.asNoop)),
      FailedStart: ($) => $.evolve({ state: StartCourseState.Failed({ reason: "Try again." }) })
    },
    head: () => [Head.title("New course")],
    view: (h, { goal, state }) =>
      Screen(
        h,
        HEADER
      )(
        StartCourse(h, {
          key: "start",
          source: "blank",
          state,
          goal,
          asked: true,
          onGoal: (typed) => NewCourseMessage.TypedGoal({ goal: typed }),
          onStart: NewCourseMessage.PressedStart()
        })
      )
  })
  .pipe(Component.provide(StartOwnCourse.layer.pipe(Layer.provideMerge(ReadsLive))))
