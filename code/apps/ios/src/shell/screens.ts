/** Which screen each route draws. The root hands this to the stack, and to the session's modal. */
import type { Native } from "@effect/ui-native"
import type { RouterStack, View } from "effect/ui"
import { IosRoute } from "../routes.ts"
import { CourseScreen } from "../screens/CourseScreen.ts"
import { CoursesScreen } from "../screens/CoursesScreen.ts"
import { HistoryScreen } from "../screens/HistoryScreen.ts"
import { NotFoundScreen } from "../screens/NotFoundScreen.ts"
import { ReaderScreen } from "../screens/ReaderScreen.ts"
import { SessionScreen } from "../screens/SessionScreen.ts"
import { SettingsScreen } from "../screens/SettingsScreen.ts"
import { CallbackScreen, SignInScreen } from "../screens/SignInScreen.ts"
import { SkillScreen } from "../screens/SkillScreen.ts"
import { TodayScreen } from "../screens/TodayScreen.ts"
import type { DateTime } from "effect"

/** What the root knows that a screen needs: the time, and whether the last sign-in ran out. */
export interface ScreenContext {
  readonly now: DateTime.Zoned | null
  readonly expired: boolean
}

const drawEntry = (context: ScreenContext) => (s: Native.H<never>, entry: RouterStack.Entry<IosRoute>) => {
  const key = `${entry.id}:${IosRoute.printPath(entry.route)}`
  const { expired, now } = context
  return IosRoute.match(entry.route, {
    SignIn: ({ search }) =>
      SignInScreen(s, {
        key,
        props: { expired, now, ...(search.return_to === undefined ? {} : { returnTo: search.return_to }) }
      }),
    AuthCallback: ({ search }) =>
      CallbackScreen(s, {
        key,
        props: {
          ...(search.code === undefined ? {} : { code: search.code }),
          ...(search.return_to === undefined ? {} : { returnTo: search.return_to })
        }
      }),
    Today: () => TodayScreen(s, { key, props: { now } }),
    Courses: ({ search }) => CoursesScreen(s, { key, props: search }),
    Course: ({ params }) => CourseScreen(s, { key, props: { ...params, now } }),
    Skill: ({ params }) => SkillScreen(s, { key, props: { ...params, now } }),
    Session: ({ params, search }) => SessionScreen(s, { key, props: { ...params, ...search } }),
    History: ({ search }) => HistoryScreen(s, { key: `${entry.id}:history`, props: { ...search, now } }),
    Reader: ({ params, search }) => ReaderScreen(s, { key, props: { ...params, ...search } }),
    Settings: ({ search }) => SettingsScreen(s, { key: `${entry.id}:settings`, props: { ...search, now } }),
    NotFound: ({ params }) => NotFoundScreen(s, { key, props: { path: params["*"] } })
  })
}

/** What the screens need from the app, all together. */
export type ScreenNeeds = View.Requirements<ReturnType<ReturnType<typeof drawEntry>>>

/** Draws one stack entry. Each screen keeps its own state, keyed by the entry, so Back finds it as it was. */
export const drawScreen = (
  context: ScreenContext
): ((s: Native.H<never>, entry: RouterStack.Entry<IosRoute>) => Native.NoTextInput<never, ScreenNeeds>) =>
  drawEntry(context)
