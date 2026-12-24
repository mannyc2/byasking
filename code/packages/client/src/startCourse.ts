/** Starting a course: the learner's own from a goal, or a shared one from its link. */
import type { CourseDetails } from "@tutor/core/capabilities/coursePages"
import type { CourseList } from "@tutor/core/capabilities/courses"
import { CourseId } from "@tutor/domain"
import { type StartCourseOptions, StartCourseState } from "@tutor/ui/corpus/logic"
import { Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { type CourseLinks, sharedCard } from "./courseCards.ts"
import { CopyCourse, GetSharedCourse, StartOwnCourse } from "./courses.ts"
import { ListCourses } from "./reads.ts"

const StartCourseProps = Schema.Struct({
  /** The shared course a link offers. Without it, the form starts the learner's own. */
  start: Schema.optional(CourseId),
  /** Goes up each time the learner asks for the form, for a host that puts the keyboard in it. */
  asks: Schema.optional(Schema.Int)
})

const StartCourseModel = Schema.Struct({ goal: Schema.String, state: StartCourseState })

export const StartCourseMessage = UiSchema.TaggedEnum({
  TypedGoal: { goal: Schema.String },
  PressedStart: {},
  Started: { courseId: CourseId },
  FailedStart: { status: Schema.Int }
})
type StartCourseMessage = typeof StartCourseMessage.Type

/** What the screen around the form hears: the course is there to open. */
export const StartCourseEvents = UiSchema.TaggedEnum({ Started: { courseId: CourseId } })

/** One way to start a course, without its view. Each form is one of its own, with its own goal and its own failure. */
export const StartCourseLogic = Component.define({
  name: "StartForm",
  props: StartCourseProps,
  model: StartCourseModel,
  message: StartCourseMessage,
  events: StartCourseEvents,
  queries: {
    // Only a shared course's card says whether the learner has it already.
    mine: { query: ListCourses, args: ({ props: { start } }) => (start === undefined ? undefined : {}) },
    shared: {
      query: GetSharedCourse,
      args: ({ props: { start } }) => (start === undefined ? undefined : { courseId: start })
    }
  }
}).logic({
  init: () => ({ goal: "", state: StartCourseState.Empty() }),
  update: {
    TypedGoal: ($, { goal }) =>
      $.evolve({ goal, state: goal.trim() === "" ? StartCourseState.Empty() : StartCourseState.Guessed() }),
    PressedStart: ($) => {
      const { start } = $.props
      const goal = $.model.goal.trim()
      if ($.model.state._tag === "Creating" || (start === undefined && goal === "")) return $.model
      const said = Command.match({
        onSuccess: ({ courseId }: { readonly courseId: CourseId }) => StartCourseMessage.Started({ courseId }),
        onFailure: ({ status }: { readonly status: number }) => StartCourseMessage.FailedStart({ status })
      })
      return $.evolve({ state: StartCourseState.Creating() }).run(
        start === undefined ? StartOwnCourse.make({ goal }).pipe(said) : CopyCourse.make({ courseId: start }).pipe(said)
      )
    },
    Started: ($, { courseId }) =>
      $.evolve({ goal: "", state: StartCourseState.Empty() }).emit(StartCourseEvents.Started({ courseId })),
    FailedStart: ($) => $.evolve({ state: StartCourseState.Failed({ reason: "Try again." }) })
  }
})

interface Reads {
  readonly mine: AsyncResult.AsyncResult<CourseList, unknown> | undefined
  readonly shared: AsyncResult.AsyncResult<CourseDetails, unknown> | undefined
}

/** The form as every host draws it. */
export const startCourseParts = (
  to: CourseLinks,
  { start }: typeof StartCourseProps.Type,
  { goal, state }: typeof StartCourseModel.Type,
  { mine, shared }: Reads
): StartCourseOptions<StartCourseMessage> => {
  const own = mine !== undefined && AsyncResult.isSuccess(mine) ? mine.value.courses : []
  return {
    key: `start:${start ?? "blank"}`,
    source: start === undefined ? "blank" : "fromSharedLink",
    state,
    goal,
    shared: start && sharedCard(to, shared, own, start),
    onGoal: (typed) => StartCourseMessage.TypedGoal({ goal: typed }),
    onStart: StartCourseMessage.PressedStart()
  }
}
