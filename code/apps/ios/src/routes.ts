/**
 * The app's screens as routes. The same paths as the web app's pages, so a
 * link to the site opens the same place here, and `byasking://` links open
 * them too: `byasking://courses/fractions` is `/courses/fractions`.
 */
import type { CourseLinks } from "@tutor/client/courseCards"
import { APP_SCHEME } from "@tutor/core/emailLink"
import { HistoryKind } from "@tutor/core/learner/history"
import { SourceId } from "@tutor/core/ports/CorpusSearch"
import { CourseId, SkillId } from "@tutor/domain"
import { pathOf } from "@effect/ui-native/NativeRouter"
import { Effect, Option, Schema, SchemaTransformation } from "effect"
import { Route } from "effect/ui"

/** The site, whose links iOS hands to the app as Universal Links. */
export const SITE_ORIGIN = "https://tutor.byasking.com"

/** What a deep link starts with: the app's own scheme, as `app.json` registers it, or the site. The rest is the route's path. */
export const DEEP_LINK_PREFIXES: ReadonlyArray<string> = [`${APP_SCHEME}://`, SITE_ORIGIN]

/** A course id as it appears in a path. Anything else is a screen that doesn't exist. */
const CourseParam = CourseId.check(Schema.isPattern(/^[a-z0-9][a-z0-9-]{0,63}$/))

/** A skill id as `create_course` takes it. */
const SkillParam = SkillId.check(Schema.isPattern(/^[a-z0-9][a-z0-9_-]{0,63}$/))

/** A source of a course, by its id in that course. */
const SourceParam = SourceId.check(Schema.isPattern(/^[a-z0-9][a-z0-9_-]{0,63}$/))

const orElse = <S extends Schema.Top>(schema: S, value: S["Type"]) =>
  schema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(value)))

/** The settings sections, in the order they're listed. A link can open any of them. */
export const SettingsTab = Schema.Literals([
  "profile",
  "agents",
  "tokens",
  "export",
  "delete",
  "notifications",
  "appearance",
  "key",
  "plan"
])
export type SettingsTab = typeof SettingsTab.Type

/** A section as a link has it. Notifications was once called Nudges, and links made then still open it. */
const SettingsTabParam = Schema.Literals([...SettingsTab.literals, "nudges"]).pipe(
  Schema.decodeTo(
    SettingsTab,
    SchemaTransformation.transform({
      decode: (tab): SettingsTab => (tab === "nudges" ? "notifications" : tab),
      encode: (tab) => tab
    })
  )
)

const isCourseParam = Schema.is(CourseParam)

/** The app's screens. Screens build links from here, so the routes are apart from App.ts, which imports them. */
export const IosRoute = Route.union(
  {
    /** Signing in. `return_to` is the path to open once the learner is in. */
    SignIn: Route.make("/sign-in", { search: { return_to: Schema.optional(Schema.String) } }),
    /** Where a magic link lands: `byasking://auth/callback?code=…`. The app trades the code for a token and moves on. */
    AuthCallback: Route.make("/auth/callback", {
      search: { code: Schema.optional(Schema.String), return_to: Schema.optional(Schema.String) }
    }),
    Today: Route.make("/"),
    /** `start` offers one shared course to start, from the catalogue or a link someone sent. */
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
    Settings: Route.make("/settings", { search: { tab: Schema.optional(SettingsTabParam) } }),
    NotFound: Route.make("/*")
  },
  // Links made before the session page moved still open it.
  Route.redirect("/session/:courseId", ({ courseId }) =>
    isCourseParam(courseId)
      ? { _tag: "Session", params: { courseId }, search: {} }
      : { _tag: "NotFound", params: { "*": `session/${courseId}` }, search: {} }
  )
)
export type IosRoute = typeof IosRoute.Type

/** The routes a signed-out learner can open. Everything else waits behind sign-in. */
export const isPublic = (route: IosRoute): boolean => route._tag === "SignIn" || route._tag === "AuthCallback"

/** The route a deep link opens, as the router opens it, or none for a link that isn't the app's. */
export const parseDeepLink = (url: string): Option.Option<IosRoute> =>
  Option.flatMap(pathOf(DEEP_LINK_PREFIXES, url), (path) => IosRoute.parse(path))

/** Sign-in's own route, remembering where the learner was. */
export const signInRoute = (returnTo?: string): IosRoute =>
  IosRoute.SignIn({ search: returnTo === undefined || returnTo === "/" ? {} : { return_to: returnTo } })

/** Where to go once signed in: the remembered path when it's one of the app's own screens, else Today. */
export const returnRoute = (returnTo: string | undefined): IosRoute => {
  const parsed = returnTo === undefined || !returnTo.startsWith("/") ? Option.none() : IosRoute.parse(returnTo)
  return Option.match(parsed, {
    onNone: () => IosRoute.Today(),
    onSome: (route) => (isPublic(route) || route._tag === "NotFound" ? IosRoute.Today() : route)
  })
}

/** The tabs at the foot of the screen. */
export const Tab = Schema.Literals(["today", "courses", "history", "settings"])
export type Tab = typeof Tab.Type

/** Which tab a screen sits under. */
export const tabOf = (route: IosRoute): Tab => {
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
    default:
      return "today"
  }
}

/** The screen each tab opens on. */
export const tabRoot = (tab: Tab): IosRoute => {
  switch (tab) {
    case "today":
      return IosRoute.Today()
    case "courses":
      return IosRoute.Courses()
    case "history":
      return IosRoute.History()
    case "settings":
      return IosRoute.Settings()
  }
}

/** Where a course's screens are, for the parts every app shares. */
export const courseLinks: CourseLinks = {
  course: (courseId) => IosRoute.Course.href({ params: { courseId } }),
  session: (courseId, review) =>
    IosRoute.Session.href({ params: { courseId }, ...(review === undefined ? {} : { search: { review } }) }),
  skill: (params) => IosRoute.Skill.href({ params }),
  start: (start) => IosRoute.Courses.href({ search: { start } })
}
