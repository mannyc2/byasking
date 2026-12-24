/** The app's ways around: the main nav, the learner's courses, and which of them the open page belongs to. */
import type { CourseList } from "@tutor/core/capabilities/courses"
import type { CourseId } from "@tutor/domain"
import type { AppShellOptions } from "@tutor/ui/dashboard/logic"
import { AppRoute } from "./routes.ts"

/** Which nav item a page sits under. A page of its own, such as signing in a device, sits under none. */
const section = (route: AppRoute) => {
  switch (route._tag) {
    case "Courses":
    case "NewCourse":
    case "Course":
    case "Skill":
    case "Reader":
    case "StudioCourse":
      return "courses"
    case "History":
      return "history"
    case "Settings":
      return "settings"
    case "Today":
      return "today"
    default:
      return undefined
  }
}

/** The course a page is about, which the list of courses marks as open. */
const courseOf = (route: AppRoute): CourseId | undefined => {
  switch (route._tag) {
    case "Course":
    case "Skill":
    case "Reader":
    case "StudioCourse":
      return route.params.courseId
    default:
      return undefined
  }
}

interface Around {
  readonly route: AppRoute
  readonly courses: CourseList["courses"]
  /** How many reviews are due, said beside Today. */
  readonly due: number
  /** A phone has the main nav as its tab bar, and no list of courses. */
  readonly narrow: boolean
}

/** Both navs, with the one link that says where the learner is. */
export const around = ({ courses, due, narrow, route }: Around) => {
  const here = section(route)
  const about = courseOf(route)
  // The course's own link says it's open. Where there's none, as on a phone, the way to all of them does.
  const open = narrow ? undefined : courses.find(({ courseId }) => courseId === about)?.courseId
  return {
    nav: {
      label: "Main",
      items: [
        {
          key: "today",
          label: "Today",
          icon: "today",
          href: AppRoute.Today.href(),
          current: here === "today",
          count: due,
          counted: "due"
        },
        {
          key: "courses",
          label: "Courses",
          icon: "courses",
          href: AppRoute.Courses.href(),
          current: here === "courses" && open === undefined
        },
        {
          key: "history",
          label: "History",
          icon: "history",
          href: AppRoute.History.href(),
          current: here === "history"
        },
        {
          key: "settings",
          label: "Settings",
          icon: "settings",
          href: AppRoute.Settings.href(),
          current: here === "settings"
        }
      ]
    },
    courses: {
      label: "Your courses",
      title: "Your courses",
      items: courses.map(({ courseId, due: dueHere, title }) => ({
        key: courseId,
        label: title,
        emblem: title,
        href: AppRoute.Course.href({ params: { courseId } }),
        current: courseId === open,
        count: dueHere,
        counted: "due"
      }))
    }
  } satisfies Pick<AppShellOptions<never>, "nav" | "courses">
}
