import { describe, expect, it } from "@effect/vitest"
import { DateTime, Schema } from "effect"
import { type Card, Rating } from "@tutor/domain"
import { LADDER_DAYS, ladderNext } from "../src/index.ts"

const Step = Schema.Int.check(Schema.isBetween({ minimum: -1, maximum: 5 }))
const Hours = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 24 * 90 }))
const t0 = DateTime.makeUnsafe("2026-12-01T00:00:00Z")

describe("ladderNext", () => {
  it.prop(
    "a correct review never brings the due date forward",
    [Step, Hours, Schema.Literals(["hard", "good", "easy"])],
    ([step, hours, rate]) => {
      const prev: Card = {
        _tag: "Ladder",
        step,
        due: step < 0 ? null : DateTime.add(t0, { days: LADDER_DAYS[step]! }),
        reps: 1,
        lapses: 0
      }
      const next = ladderNext(prev, rate, DateTime.add(t0, { hours }))
      return prev.due === null || !DateTime.isLessThan(next.due!, prev.due)
    }
  )
  it.prop("a wrong review never lengthens the interval", [Step, Rating], ([step]) => {
    const prev: Card = { _tag: "Ladder", step, due: null, reps: 1, lapses: 0 }
    return ladderNext(prev, "again", t0).step <= Math.max(0, step)
  })
  it("climbs and resets", () => {
    let c: Card = { _tag: "Ladder", step: -1, due: null, reps: 0, lapses: 0 }
    c = ladderNext(c, "good", t0)
    expect(c.step).toBe(0)
    c = ladderNext(c, "easy", t0)
    expect(c.step).toBe(2)
    c = ladderNext(c, "again", t0)
    expect([c.step, c.lapses]).toEqual([0, 1])
  })
})
