/**
 * Starting a course: the learner's own from a goal, or a shared one from its
 * link. A component of its own, so each form keeps its own state and speaks
 * for itself to VoiceOver.
 */
import { Native } from "@effect/ui-native"
import { CourseId } from "@tutor/domain"
import { StartCourseState } from "@tutor/ui/corpus/logic"
import { StartCourse } from "@tutor/ui/corpus/native"
import { Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { go } from "../../navigation.ts"
import { IosRoute } from "../../routes.ts"
import { notThereYet } from "../../services/api.ts"
import { CatalogueLive, CopyCourse, GetSharedCourse, StartOwnCourse } from "../../services/catalogue.ts"
import { PlayHaptic } from "../../services/haptics.ts"
import { ListCourses, ReadsLive } from "../../services/queries.ts"
import { sharedCard } from "./view.ts"

const StartMessage = UiSchema.TaggedEnum({
  TypedGoal: { goal: Schema.String },
  PressedStart: {},
  Started: { courseId: CourseId },
  FailedStart: { reason: Schema.String }
})

const failedWords = (status: number) =>
  notThereYet(status)
    ? "Courses can't be started here yet. Ask your agent to make one with you."
    : status === 0
      ? "The tutor can't be reached. Try again once you're online."
      : "The course didn't start. Try again."

const felt = (kind: "success" | "error") => PlayHaptic.make({ kind }).pipe(Command.asNoop)

export const StartForm = Native.component({
  name: "StartForm",
  /** `start` is the shared course a link offers; without it, the form starts the learner's own. */
  props: Schema.Struct({ start: Schema.optional(CourseId) }),
  model: Schema.Struct({ goal: Schema.String, state: StartCourseState }),
  message: StartMessage,
  queries: {
    mine: { query: ListCourses, args: () => ({}) },
    shared: {
      query: GetSharedCourse,
      args: ({ props }) => (props.start === undefined ? undefined : { courseId: props.start })
    }
  }
})
  .make({
    init: () => ({ goal: "", state: StartCourseState.Empty() }),
    update: {
      TypedGoal: ($, { goal }) =>
        $.evolve({ goal, state: goal.trim() === "" ? StartCourseState.Empty() : StartCourseState.Guessed() }),
      PressedStart: ($) => {
        if ($.model.state._tag === "Creating") return $.model
        const { start } = $.props
        const goal = $.model.goal.trim()
        if (start === undefined && goal === "") return $.model
        const started = Command.match({
          onSuccess: ({ courseId }: { readonly courseId: CourseId }) => StartMessage.Started({ courseId }),
          onFailure: ({ status }: { readonly status: number }) =>
            StartMessage.FailedStart({ reason: failedWords(status) })
        })
        return $.evolve({ state: StartCourseState.Creating() }).run(
          start === undefined
            ? StartOwnCourse.make({ goal }).pipe(started)
            : CopyCourse.make({ courseId: start }).pipe(started)
        )
      },
      Started: ($, { courseId }) =>
        $.evolve({ goal: "", state: StartCourseState.Empty() }).run(
          go(IosRoute.Course({ params: { courseId } })),
          felt("success")
        ),
      FailedStart: ($, { reason }) => $.evolve({ state: StartCourseState.Failed({ reason }) }).run(felt("error"))
    },
    view: (h, model) => {
      const { start } = h.props
      const { mine, shared } = h.queries
      const own = AsyncResult.isSuccess(mine) ? mine.value.courses : []
      const offered = start === undefined ? undefined : sharedCard(shared, own, start)
      return StartCourse(h, {
        key: start === undefined ? "start:blank" : `start:${start}`,
        source: start === undefined ? "blank" : "fromSharedLink",
        state: model.state,
        goal: model.goal,
        ...(offered === undefined ? {} : { shared: offered }),
        onGoal: (goal) => StartMessage.TypedGoal({ goal }),
        onStart: StartMessage.PressedStart()
      })
    }
  })
  .pipe(Component.provide(Layer.mergeAll(CatalogueLive, PlayHaptic.layer).pipe(Layer.provideMerge(ReadsLive))))
