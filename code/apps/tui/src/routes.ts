/** The app's screens, as addresses. A link is one of these, and so is what `byasking start` opens. */
import { orElse, sharedRoutes, tabParam } from "@tutor/client/routes"
import { Schema } from "effect"
import { Route } from "effect/ui"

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

/** The site's own tabs, each at the first one it covers here, and Nudges, which is what Notifications was once called. */
const SettingsTabParam = tabParam(SettingsTab.literals, {
  billing: "plan",
  connections: "agents",
  data: "export",
  nudges: "notifications"
})

export const TuiRoute = Route.union({
  ...sharedRoutes,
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
