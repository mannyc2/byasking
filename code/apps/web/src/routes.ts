import { CourseParam, orElse, sharedRoutes, tabParam } from "@tutor/client/routes"
import { Schema } from "effect"
import { Route } from "effect/ui"

/**
 * The settings tabs, in the order they're listed. A link can open any of them. A new tab comes with its view in
 * pages/Settings.ts, which draws each one by name and has nothing to draw for a tab it doesn't know.
 */
export const SettingsTab = Schema.Literals(["profile", "appearance", "notifications", "billing", "connections", "data"])
export type SettingsTab = typeof SettingsTab.Type

/** Tabs that were renamed or joined to another. Links in mails, bookmarks and older apps still open the right one. */
const SettingsTabParam = tabParam(SettingsTab.literals, {
  nudges: "notifications",
  plan: "billing",
  agents: "connections",
  key: "connections",
  tokens: "connections",
  export: "data",
  delete: "data"
})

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
    ...sharedRoutes,
    /** What's due. With `connect=agent`, how to connect one is open over it. */
    Today: Route.make("/", { search: { connect: Schema.optional(Schema.Literal("agent")) } }),
    /** Where a course of one's own begins: one question. Not under `/studio`, where any word could be a course's id. */
    NewCourse: Route.make("/new"),
    /** The course itself, or with `tab=people`, who else is learning it and who can open it. */
    Course: Route.make("/courses/:courseId", {
      params: { courseId: CourseParam },
      search: { tab: Schema.optional(CourseTab) }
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
