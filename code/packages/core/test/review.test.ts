import { describe, expect, it } from "@effect/vitest"
import { Level, SkillId } from "@tutor/domain"
import { DateTime } from "effect"
import { reviewAsked } from "../src/hosted/review.ts"

const now = DateTime.makeUnsafe("2026-12-19T10:20:00Z")
const area = SkillId.make("area")
const course = (dueAt: string | null) => ({
  skills: [
    {
      skillId: area,
      name: "Area",
      prerequisites: [],
      level: Level.make(3),
      dueAt: dueAt === null ? null : DateTime.makeUnsafe(dueAt),
      misconceptions: []
    }
  ]
})

describe("what our tutor is asked when a learner picks a review", () => {
  it("names the skill, from the moment it's due", () => {
    const asked = { skill: "Area", message: 'Review "Area" with me. It\'s due.' }
    expect(reviewAsked(course("2026-12-18T08:00:00Z"), area, now)).toEqual(asked)
    expect(reviewAsked(course("2026-12-19T10:20:00Z"), area, now)).toEqual(asked)
  })

  it("is nothing for a skill that isn't due, or isn't in the course", () => {
    expect(reviewAsked(course("2026-12-20T08:00:00Z"), area, now)).toBeUndefined()
    expect(reviewAsked(course(null), area, now)).toBeUndefined()
    expect(reviewAsked(course("2026-12-18T08:00:00Z"), SkillId.make("proofs"), now)).toBeUndefined()
  })
})
