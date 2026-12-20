import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Schema } from "effect"
import { inPrerequisiteOrder, SkillId, type SkillSeed, validateSkillMap } from "../src/index.ts"

const seed = (id: string, ...prerequisites: ReadonlyArray<string>): SkillSeed => ({
  id: SkillId.make(id),
  name: id,
  prerequisites: prerequisites.map((p) => SkillId.make(p))
})
/** Skills that only need earlier ones, so every generated map is valid. */
const ValidMap = Arbitrary.map(
  Arbitrary.array(Arbitrary.schema(Schema.Array(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 9 })))), {
    minLength: 1,
    maxLength: 10
  }),
  (rows) => rows.map((needs, i) => seed(`s${i}`, ...new Set(needs.filter((n) => n < i).map((n) => `s${n}`)))).reverse()
)

describe("skill maps", () => {
  it.each([
    ["an empty map", []],
    ["a repeated id", [seed("a"), seed("a")]],
    ["a prerequisite outside the map", [seed("a", "b")]],
    ["a cycle", [seed("a", "b"), seed("b", "a")]],
    ["a skill that needs itself", [seed("a", "a")]]
  ])("reports %s", (_, skills) => expect(validateSkillMap(skills)).not.toEqual([]))

  it("reports a prerequisite listed twice for the same skill", () => {
    expect(validateSkillMap([seed("a"), seed("b", "a", "a")])).toEqual(["skill b lists a twice"])
  })

  it.prop("orders every valid map with prerequisites first", [ValidMap], ([skills]) => {
    expect(validateSkillMap(skills)).toEqual([])
    const order = inPrerequisiteOrder(skills)
    expect([...order].sort()).toEqual(skills.map((s) => s.id).sort())
    for (const s of skills) for (const p of s.prerequisites) expect(order.indexOf(p)).toBeLessThan(order.indexOf(s.id))
  })
})
