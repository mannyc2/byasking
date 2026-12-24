import type { CourseLinks } from "@tutor/client/courseCards"
import { Effect, Schema, SchemaTransformation } from "effect"
import { Route } from "effect/ui"
import { HistoryKind } from "@tutor/core/learner/history"
import { SourceId } from "@tutor/core/ports/CorpusSearch"
import { CourseId, SkillId } from "@tutor/domain"

/** A course id as it appears in a path. Anything else is a page that doesn't exist. */
const CourseParam = CourseId.check(Schema.isPattern(/^[a-z0-9][a-z0-9-]{0,63}$/))

/** A skill id as `create_course` takes it. */
const SkillParam = SkillId.check(Schema.isPattern(/^[a-z0-9][a-z0-9_-]{0,63}$/))

/** A source of a course, by its id in that course. */
const SourceParam = SourceId.check(Schema.isPattern(/^[a-z0-9][a-z0-9_-]{0,63}$/))

const orElse = <S extends Schema.Top>(schema: S, value: S["Type"]) =>
  schema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(value)))

/**
 * The settings tabs, in the order they're listed. A link can open any of them. A new tab comes with its view in
 * pages/Settings.ts, which draws each one by name and has nothing to draw for a tab it doesn't know.
 */
export const SettingsTab = Schema.Literals(["profile", "appearance", "notifications", "billing", "connections", "data"])
export type SettingsTab = typeof SettingsTab.Type

/** Tabs that were renamed or joined to another. Links in mails, bookmarks and older apps still open the right one. */
const movedTabs = {
  nudges: "notifications",
  plan: "billing",
  agents: "connections",
  key: "connections",
  tokens: "connections",
  export: "data",
  delete: "data"
} as const satisfies Record<string, SettingsTab>

/** A tab as an address has it. It reads the old names too, and only ever writes the new ones. */
const SettingsTabParam = Schema.Literals([
  ...SettingsTab.literals,
  "nudges",
  "plan",
  "agents",
  "key",
  "tokens",
  "export",
  "delete"
]).pipe(
  Schema.decodeTo(
    SettingsTab,
    SchemaTransformation.transform({
      decode: (tab): SettingsTab =>
        tab in movedTabs ? movedTabs[tab as keyof typeof movedTabs] : (tab as SettingsTab),
      encode: (tab) => tab
    })
  )
)

/** Where an account's data is kept: `g` wherever is nearest, `e` only in the EU. As `@tutor/core` has it. */
export const Jurisdiction = Schema.Literals(["g", "e"])
export type Jurisdiction = typeof Jurisdiction.Type

/** A course's page keeps what's yours apart from what others see. */
export const CourseTab = Schema.Literals(["skills", "people"])
export type CourseTab = typeof CourseTab.Type

const isCourseParam = Schema.is(CourseParam)

/** The app's pages. Pages build links from here, so the routes are apart from App.ts, which imports the pages. */
export const AppRoute = Route.union(
  {
    Today: Route.make("/"),
    /** `start` offers one shared course to start, from the catalogue or a link someone sent. */
    Courses: Route.make("/courses", {
      search: { q: Schema.optional(Schema.String), start: Schema.optional(CourseParam) }
    }),
    /** Where a course of one's own begins: one question. Not under `/studio`, where any word could be a course's id. */
    NewCourse: Route.make("/new"),
    /** The course itself, or with `tab=people`, who else is learning it and who can open it. */
    Course: Route.make("/courses/:courseId", {
      params: { courseId: CourseParam },
      search: { tab: Schema.optional(CourseTab) }
    }),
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
    /** Where a course is changed: its skill map and its texts. */
    StudioCourse: Route.make("/studio/:courseId", { params: { courseId: CourseParam } }),
    /** The public front door: what the tutor is, and a lesson to try with no account. */
    Landing: Route.make("/welcome"),
    /**
     * Where a terminal's sign-in is let in: `byasking login` prints a code, and this page sends it. The server's own
     * link to it names the code `code`; a link written by hand may say `user_code`.
     */
    Device: Route.make("/device", {
      search: { user_code: Schema.optional(Schema.String), code: Schema.optional(Schema.String) }
    }),
    /**
     * The API Worker's page. The app only passes through it, with a full page load. `jurisdiction` asks for the
     * learner's data to be kept in the EU (`e`) rather than wherever is nearest (`g`, the default).
     */
    SignIn: Route.make("/sign-in", {
      search: { return_to: Schema.optional(Schema.String), jurisdiction: Schema.optional(Jurisdiction) }
    }),
    NotFound: Route.make("/*")
  },
  // The studio had a page of its own that listed the learner's courses again. The Courses page is that list.
  Route.redirect("/studio", () => ({ _tag: "Courses", params: {}, search: {} })),
  // Links made before the session page moved still open it.
  Route.redirect("/session/:courseId", ({ courseId }) =>
    isCourseParam(courseId)
      ? { _tag: "Session", params: { courseId }, search: {} }
      : { _tag: "NotFound", params: { "*": `session/${courseId}` }, search: {} }
  )
)
export type AppRoute = typeof AppRoute.Type

/** Where sign-in sends the learner back to: the page they're on. Only the EU is named: everywhere else is the default. */
export const signInHref = (returnTo: string, jurisdiction: Jurisdiction = "g") =>
  AppRoute.SignIn.href({
    search: { return_to: returnTo, jurisdiction: jurisdiction === "e" ? jurisdiction : undefined }
  })

/** Where a course's screens are, for the parts every app shares. */
export const courseLinks: CourseLinks = {
  course: (courseId) => AppRoute.Course.href({ params: { courseId } }),
  session: (courseId, review) =>
    AppRoute.Session.href({ params: { courseId }, ...(review === undefined ? {} : { search: { review } }) }),
  skill: (params) => AppRoute.Skill.href({ params }),
  start: (start) => AppRoute.Courses.href({ search: { start } })
}
