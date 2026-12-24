/** Pulling a screen down to read it again. */
import { BrowseCatalogue } from "@tutor/client/courses"
import { GetAgents, GetCourse, GetDueReviews, GetHistory, GetSkillHistory, ListCourses } from "@tutor/client/reads"
import { Effect, Schema } from "effect"
import { Command, type Query } from "effect/ui"

const Pulled = Schema.Literals(["Today", "Courses", "Course", "Skill", "History"])
type Pulled = typeof Pulled.Type

/** What each screen shows. The screens under it keep what they have until they're looked at. */
const reads: Record<Pulled, ReadonlyArray<Query.Target>> = {
  Today: [ListCourses, GetDueReviews, GetAgents],
  Courses: [ListCourses, BrowseCatalogue],
  Course: [GetCourse],
  Skill: [GetCourse, GetSkillHistory],
  History: [GetHistory, ListCourses]
}

/** Marks what a screen shows stale, so it's read again. */
export class PullToRefresh extends Command.Service<PullToRefresh>()("tutor/ios/PullToRefresh", {
  args: { screen: Pulled },
  invalidates: ({ screen }) => reads[screen]
}) {
  static readonly layer = this.toLayer(() => Effect.void)
}

/** Reads a screen again. `h.isRunning(PullToRefresh)` until every answer is back, so the spinner turns that long. */
export const pulled = (screen: Pulled) =>
  PullToRefresh.make({ screen }).pipe(Command.afterRefetch("30 seconds"), Command.asNoop)
