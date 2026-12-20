import { describe, expect, it } from "@effect/vitest"
import { DateTime, Schema } from "effect"
import { CourseList } from "@tutor/core/capabilities/courses"
import { DueReviews } from "@tutor/core/views"
import { reviewsOf, startsOn } from "../src/pages/Today.logic.ts"
import { courses, dueReviews } from "./support/api.ts"

const now = DateTime.makeZonedUnsafe("2026-12-19T09:00:00Z", { timeZone: "Europe/Athens" })
const listOf = (...due: ReadonlyArray<number>) =>
  Schema.decodeSync(Schema.toCodecJson(CourseList))({
    courses: courses.courses.map((course, i) => ({ ...course, activeAgent: null, due: due[i] ?? 0 }))
  })
/** This many due reviews, of which the first `overdue` came due yesterday. */
const dueOf = (count: number, overdue: number) =>
  Schema.decodeSync(Schema.toCodecJson(DueReviews))({
    ...dueReviews,
    dueNow: Array.from({ length: count }, (_, i) => ({
      courseId: "geometry",
      skillId: `skill-${i}`,
      name: `Skill ${i}`,
      level: 1,
      dueAt: i < overdue ? "2026-12-18T08:00:00.000Z" : "2026-12-19T08:00:00.000Z"
    }))
  })
const counts = (list: CourseList, due: DueReviews) => {
  const { due: all, overdue } = reviewsOf(list, due, now)
  return { due: all, overdue }
}

describe("what's due", () => {
  it("counts what the courses count, which may be more than one answer holds", () => {
    expect(counts(listOf(90, 60), dueOf(100, 3))).toEqual({ due: 150, overdue: 3 })
  })

  it("never counts fewer than it lists, when the courses were read before the reviews", () => {
    expect(counts(listOf(0, 0), dueOf(2, 0))).toEqual({ due: 2, overdue: 0 })
  })

  it("knows all hundred are overdue when those are all there are", () => {
    expect(counts(listOf(100, 0), dueOf(100, 100))).toEqual({ due: 100, overdue: 100 })
  })

  it("gives no number for overdue when some that didn't fit may be overdue too", () => {
    expect(counts(listOf(100, 50), dueOf(100, 100))).toEqual({ due: 150, overdue: 0 })
  })

  it("starts with the oldest review's course, and else with the course taught last", () => {
    expect(startsOn(listOf(1, 1), dueOf(1, 0))).toBe("geometry")
    expect(startsOn(listOf(0, 0), dueOf(0, 0))).toBe("logic")
  })
})
