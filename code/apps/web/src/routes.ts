import { Effect, Schema } from "effect"
import { Route } from "effect/ui"
import { CourseId, SkillId } from "@tutor/domain"

/** A course id as it appears in a path. Anything else is a page that doesn't exist. */
const CourseParam = CourseId.check(Schema.isPattern(/^[a-z0-9][a-z0-9-]{0,63}$/))

/** A skill id as `create_course` takes it. */
const SkillParam = SkillId.check(Schema.isPattern(/^[a-z0-9][a-z0-9_-]{0,63}$/))

/** A source of a course, by its id in that course. */
const SourceParam = Schema.String.check(Schema.isPattern(/^[a-z0-9][a-z0-9_-]{0,63}$/))

const orElse = <S extends Schema.Top>(schema: S, value: S["Type"]) =>
  schema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(value)))

/**
 * The settings tabs, in the order they're listed. A link can open any of them. A new tab comes with its view in
 * pages/Settings.ts, which draws each one by name and has nothing to draw for a tab it doesn't know.
 */
export const SettingsTab = Schema.Literals([
  "profile",
  "agents",
  "tokens",
  "export",
  "delete",
  "nudges",
  "appearance",
  "key"
])
export type SettingsTab = typeof SettingsTab.Type

/** What History shows: everything, only sessions, or only checks with one grade. */
export const HistoryKind = Schema.Literals(["all", "sessions", "correct", "partial", "wrong"])
export type HistoryKind = typeof HistoryKind.Type

const isCourseParam = Schema.is(CourseParam)

/** The app's pages. Pages build links from here, so the routes are apart from App.ts, which imports the pages. */
export const AppRoute = Route.union(
  {
    Today: Route.make("/"),
    /** `start` offers one shared course to start, from the catalogue or a link someone sent. */
    Courses: Route.make("/courses", {
      search: { q: Schema.optional(Schema.String), start: Schema.optional(CourseParam) }
    }),
    Course: Route.make("/courses/:courseId", { params: { courseId: CourseParam } }),
    Skill: Route.make("/courses/:courseId/skills/:skillId", { params: { courseId: CourseParam, skillId: SkillParam } }),
    Session: Route.make("/sessions/:courseId", { params: { courseId: CourseParam } }),
    History: Route.make("/history", {
      search: { course: Schema.optional(CourseParam), kind: orElse(HistoryKind, "all") }
    }),
    Reader: Route.make("/reader/:courseId/:sourceId", {
      params: { courseId: CourseParam, sourceId: SourceParam },
      search: { ref: Schema.optional(Schema.String) }
    }),
    Settings: Route.make("/settings", { search: { tab: orElse(SettingsTab, "profile") } }),
    /** Where a course is made: its skill map and its texts. A course id opens that course to edit. */
    Studio: Route.make("/studio"),
    StudioCourse: Route.make("/studio/:courseId", { params: { courseId: CourseParam } }),
    /** The public front door: what the tutor is, and a lesson to try with no account. */
    Landing: Route.make("/welcome"),
    /** The API Worker's page. The app only passes through it, with a full page load. */
    SignIn: Route.make("/sign-in", { search: { return_to: Schema.optional(Schema.String) } }),
    NotFound: Route.make("/*")
  },
  // Links made before the session page moved still open it.
  Route.redirect("/session/:courseId", ({ courseId }) =>
    isCourseParam(courseId)
      ? { _tag: "Session", params: { courseId }, search: {} }
      : { _tag: "NotFound", params: { "*": `session/${courseId}` }, search: {} }
  )
)
export type AppRoute = typeof AppRoute.Type

/** Where sign-in sends the learner back to: the page they're on. */
export const signInHref = (returnTo: string) => AppRoute.SignIn.href({ search: { return_to: returnTo } })
