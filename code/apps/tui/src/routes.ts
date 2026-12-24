/** The app's screens, as addresses. A link is one of these, and so is what `byasking start` opens. */
import type { CourseLinks } from "@tutor/client/courseCards"
import { HistoryKind } from "@tutor/core/learner/history"
import { SourceId } from "@tutor/core/ports/CorpusSearch"
import { Effect, Schema, SchemaTransformation } from "effect"
import { Route } from "effect/ui"
import { CourseId, SkillId } from "@tutor/domain"

/** A course id as it appears in a path. Anything else is a screen that doesn't exist. */
const CourseParam = CourseId.check(Schema.isPattern(/^[a-z0-9][a-z0-9-]{0,63}$/))
const SkillParam = SkillId.check(Schema.isPattern(/^[a-z0-9][a-z0-9_-]{0,63}$/))
const SourceParam = SourceId.check(Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/))

const orElse = <S extends Schema.Top>(schema: S, value: S["Type"]) =>
  schema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(value)))

/** The settings tabs, in the order they're listed. */
export const SettingsTab = Schema.Literals([
  "profile",
  "agents",
  "tokens",
  "key",
  "plan",
  "notifications",
  "appearance",
  "export",
  "delete"
])
export type SettingsTab = typeof SettingsTab.Type

/** A tab as an address has it. Notifications was once called Nudges, and that still opens it. */
const SettingsTabParam = Schema.Literals([...SettingsTab.literals, "nudges"]).pipe(
  Schema.decodeTo(
    SettingsTab,
    SchemaTransformation.transform({
      decode: (tab): SettingsTab => (tab === "nudges" ? "notifications" : tab),
      encode: (tab) => tab
    })
  )
)

export const TuiRoute = Route.union({
  Today: Route.make("/"),
  /** `start` offers one shared course to start. */
  Courses: Route.make("/courses", {
    search: { q: Schema.optional(Schema.String), start: Schema.optional(CourseParam) }
  }),
  Course: Route.make("/courses/:courseId", { params: { courseId: CourseParam } }),
  Skill: Route.make("/courses/:courseId/skills/:skillId", { params: { courseId: CourseParam, skillId: SkillParam } }),
  /** `review` is the skill the learner came to review, which our own tutor begins with. */
  Session: Route.make("/sessions/:courseId", {
    params: { courseId: CourseParam },
    search: { review: Schema.optional(SkillParam) }
  }),
  History: Route.make("/history", {
    search: { course: Schema.optional(CourseParam), kind: orElse(HistoryKind, "all") }
  }),
  Reader: Route.make("/reader/:courseId/:sourceId", {
    params: { courseId: CourseParam, sourceId: SourceParam },
    search: { ref: Schema.optional(Schema.String) }
  }),
  Settings: Route.make("/settings", { search: { tab: orElse(SettingsTabParam, "profile") } }),
  Login: Route.make("/login")
})
export type TuiRoute = typeof TuiRoute.Type

/** The places the top line lists, each under its number. */
export const Section = Schema.Literals(["today", "courses", "history", "settings"])
export type Section = typeof Section.Type

/** Which of them a screen sits under. Signing in sits under none. */
export const sectionOf = (route: TuiRoute): Section | undefined => {
  switch (route._tag) {
    case "Courses":
    case "Course":
    case "Skill":
    case "Reader":
      return "courses"
    case "History":
      return "history"
    case "Settings":
      return "settings"
    case "Login":
      return undefined
    default:
      return "today"
  }
}

export const sectionRoute: Record<Section, TuiRoute> = {
  today: TuiRoute.Today(),
  courses: TuiRoute.Courses({ search: {} }),
  history: TuiRoute.History({ search: { kind: "all" } }),
  settings: TuiRoute.Settings({ search: { tab: "profile" } })
}

/** Where a course's screens are, for the parts every app shares. */
export const courseLinks: CourseLinks = {
  course: (courseId) => TuiRoute.Course.href({ params: { courseId } }),
  session: (courseId, review) =>
    TuiRoute.Session.href({ params: { courseId }, ...(review === undefined ? {} : { search: { review } }) }),
  skill: (params) => TuiRoute.Skill.href({ params }),
  start: (start) => TuiRoute.Courses.href({ search: { start } })
}
