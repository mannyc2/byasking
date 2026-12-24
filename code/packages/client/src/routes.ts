/** The addresses every app has. A link to one opens the same place on the site, in the terminal and on a phone. */
import { HistoryKind } from "@tutor/core/learner/history"
import { SourceId } from "@tutor/core/ports/CorpusSearch"
import { CourseId, SkillId } from "@tutor/domain"
import { Effect, Schema, SchemaGetter, Struct } from "effect"
import { Route } from "effect/ui"
import type { CourseLinks } from "./courseCards.ts"

/** A course id as it appears in a path. Anything else is a page that doesn't exist. */
export const CourseParam = CourseId.check(Schema.isPattern(/^[a-z0-9][a-z0-9-]{0,63}$/))

/** A skill id as `create_course` takes it. */
const SkillParam = SkillId.check(Schema.isPattern(/^[a-z0-9][a-z0-9_-]{0,63}$/))

/** A source of a course, by its id in that course. */
const SourceParam = SourceId.check(Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/))

/** What an address means when it leaves something out. */
export const orElse = <S extends Schema.Top>(schema: S, value: S["Type"]) =>
  schema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(value)))

/**
 * An app's settings tab as an address has it. `moved` holds the names it goes by elsewhere, which are read and never
 * written: older names, in mails and bookmarks, and the names of an app that groups its settings another way.
 */
export const tabParam = <const Tab extends string, const Moved extends string>(
  tabs: ReadonlyArray<Tab>,
  moved: Readonly<Record<Moved, Tab>>
) => {
  const tab = Schema.Literals(tabs)
  const elsewhere = Schema.Literals(Struct.keys(moved)).pipe(
    Schema.decodeTo(tab, {
      decode: SchemaGetter.transform((name) => moved[name]),
      encode: SchemaGetter.forbidden(() => "An address is written with the app's own name for a tab")
    })
  )
  return Schema.Union([tab, elsewhere])
}

export const sharedRoutes = {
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
  })
}

const SharedRoute = Route.union(sharedRoutes)

/** Where a course's screens are, for the parts every app shares. */
export const courseLinks: CourseLinks = {
  courses: SharedRoute.Courses.href({ search: {} }),
  course: (courseId) => SharedRoute.Course.href({ params: { courseId } }),
  session: (courseId, review) =>
    SharedRoute.Session.href({ params: { courseId }, ...(review === undefined ? {} : { search: { review } }) }),
  skill: (params) => SharedRoute.Skill.href({ params }),
  start: (start) => SharedRoute.Courses.href({ search: { start } })
}
