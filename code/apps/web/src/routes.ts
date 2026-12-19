import { Schema } from "effect"
import { Route } from "effect/ui"
import { CourseId } from "@tutor/domain"

/** A course id as it appears in a path. Anything else is a page that doesn't exist. */
const CourseParam = CourseId.check(Schema.isPattern(/^[a-z0-9][a-z0-9-]{0,63}$/))

/** The app's pages. Pages build links from here, so the routes are apart from App.ts, which imports the pages. */
export const AppRoute = Route.union({
  Today: Route.make("/"),
  Course: Route.make("/courses/:courseId", { params: { courseId: CourseParam } }),
  Session: Route.make("/session/:courseId", { params: { courseId: CourseParam } }),
  Settings: Route.make("/settings"),
  NotFound: Route.make("/*")
})
export type AppRoute = typeof AppRoute.Type
