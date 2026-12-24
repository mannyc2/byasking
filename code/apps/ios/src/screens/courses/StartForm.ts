import { Native } from "@effect/ui-native"
import { CatalogueLive } from "@tutor/client/courses"
import { ReadsLive } from "@tutor/client/reads"
import { courseLinks } from "@tutor/client/routes"
import { StartCourseLogic, startCourseParts } from "@tutor/client/startCourse"
import { StartCourseState } from "@tutor/ui/corpus/logic"
import { StartCourse } from "@tutor/ui/corpus/native"
import { Layer } from "effect"
import { Component } from "effect/ui"
import { felt, PlayHaptic } from "../../services/haptics.ts"

const OFFLINE = StartCourseState.Failed({ reason: "The tutor can't be reached. Try again once you're online." })

/** Starting a course. A component of its own, so each form speaks for itself to VoiceOver. */
export const StartForm = Native.component(StartCourseLogic)
  .make({
    update: {
      Started: ($) => $.run(felt("success")),
      FailedStart: ($, { status }) => $.evolve(status === 0 ? { state: OFFLINE } : {}).run(felt("error"))
    },
    view: (h, model) => StartCourse(h, startCourseParts(courseLinks, h.props, model, h.queries))
  })
  .pipe(Component.provide(Layer.mergeAll(CatalogueLive, PlayHaptic.layer).pipe(Layer.provideMerge(ReadsLive))))
