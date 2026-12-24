/** The catalogue's rules that every store of it follows: what a publish does, and what the owner's totals count. */
import { DateTime, Equal, Result } from "effect"
import { CourseVersion, InvalidSkillMap, validateSkillMap } from "@tutor/domain"
import type * as Catalogue from "../capabilities/catalogue.ts"
import { RightsNotConfirmed } from "./CorpusSearch.ts"

/**
 * What the owner's totals count, and by how much each event moves them. An event says nothing about who did it. `active`
 * starts again every week, and a learner's own store sends it at most once in one.
 */
export const COUNTED = {
  enrolled: { of: "enrolled", by: 1 },
  left: { of: "enrolled", by: -1 },
  active: { of: "active", by: 1 },
  finished: { of: "finished", by: 1 },
  unfinished: { of: "finished", by: -1 }
} as const
export type CountEvent = keyof typeof COUNTED

/** Weeks start on Monday, UTC. The first of them began on Monday 29 December 1969. */
export const weekOf = (now: DateTime.Utc): number => Math.floor((DateTime.toEpochMillis(now) / 86_400_000 + 3) / 7)

/**
 * The version a publish leaves a course at. A draft is published as it stands. After that a change makes a new version,
 * and publishing the same thing again makes none, so learners are never offered an update with nothing in it.
 */
export const decidePublish = (
  latest: Catalogue.CourseEdition,
  input: Catalogue.PublishInput,
  { now, sourcesAdded }: { readonly now: DateTime.Utc; readonly sourcesAdded: boolean }
): Result.Result<Catalogue.CourseEdition, RightsNotConfirmed | InvalidSkillMap> => {
  const { courseId, rightsConfirmed, skills = latest.skills, summary, title = latest.title, visibility } = input
  if (visibility === "private") return Result.succeed(latest)
  if (visibility === "public" && !rightsConfirmed) return Result.fail(new RightsNotConfirmed({ courseId }))
  const problems = validateSkillMap(skills)
  if (problems.length > 0) return Result.fail(new InvalidSkillMap({ problems }))
  const next = { title, skills, summary, publishedAt: now }
  if (latest.publishedAt === null) return Result.succeed({ ...next, version: latest.version })
  const same = !sourcesAdded && title === latest.title && Equal.equals(skills, latest.skills)
  return Result.succeed(same ? latest : { ...next, version: CourseVersion.make(latest.version + 1) })
}
