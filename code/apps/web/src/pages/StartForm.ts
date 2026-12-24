import { CatalogueLive } from "@tutor/client/courses"
import { courseLinks } from "@tutor/client/routes"
import { StartCourseLogic, startCourseParts } from "@tutor/client/startCourse"
import { StartCourse } from "@tutor/ui/corpus/web"
import { Layer } from "effect"
import { Component } from "effect/ui"
import { Html } from "effect/ui/html"
import { ReadsLive } from "../services/live.ts"

/** Starting a course, under a heading that says what starts: the page's own question, or the shared course's offer. */
export const StartForm = Html.component(StartCourseLogic)
  .make({
    view: (h, model) => StartCourse(h, { ...startCourseParts(courseLinks, h.props, model, h.queries), asked: true })
  })
  .pipe(Component.provide(CatalogueLive.pipe(Layer.provideMerge(ReadsLive))))
