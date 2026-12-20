import { describe, expect, it } from "@effect/vitest"
import { DateTime, Duration, Effect, Option, Result } from "effect"
import { TestClock } from "effect/testing"
import {
  canMarkMastered,
  DELAYED_FINAL_DELAY,
  defaultDemotionRules,
  delayedFinalDueAt,
  shouldDemote
} from "../src/deciders/demotion.ts"
import { decideLevelChange, type Evidence, localDay } from "../src/index.ts"
import { a, check, day, enrolled, level, session, started, stateOf } from "./fixtures.ts"

const miss = (at: DateTime.Utc, over: Partial<Evidence> = {}, zone = "UTC"): Evidence => ({
  kind: "practice",
  outcome: "wrong",
  prompted: false,
  day: localDay(at, zone),
  at,
  ...over
})

describe("shouldDemote", () => {
  const skill = { level: level(3) }

  it("lowers a level one step after two unprompted misses on two days", () => {
    expect(shouldDemote(skill, [miss(day(3, 10)), miss(day(4, 10))])).toEqual(
      Option.some({ from: level(3), to: level(2), days: ["2026-12-03", "2026-12-04"] })
    )
  })

  it("needs two days, not two misses", () => {
    expect(shouldDemote(skill, [miss(day(3, 9)), miss(day(3, 18))])).toEqual(Option.none())
    expect(shouldDemote(skill, [miss(day(3, 9))])).toEqual(Option.none())
  })

  it("leaves prompted misses and other outcomes out", () => {
    const evidence = [
      miss(day(3, 10), { prompted: true }),
      miss(day(4, 10)),
      miss(day(5, 10), { outcome: "partial" }),
      miss(day(6, 10), { outcome: "correct" })
    ]
    expect(shouldDemote(skill, evidence)).toEqual(Option.none())
  })

  it("doesn't take a midnight for a second day", () => {
    expect(shouldDemote(skill, [miss(day(3, 23)), miss(day(4, 1))])).toEqual(Option.none())
    // Two local days in the learner's own zone, still only two hours apart.
    const tokyo = [miss(day(3, 14), {}, "Asia/Tokyo"), miss(day(3, 16), {}, "Asia/Tokyo")]
    expect(new Set(tokyo.map((e) => e.day)).size).toBe(2)
    expect(shouldDemote(skill, tokyo)).toEqual(Option.none())
  })

  it("has nowhere to go from level 0", () => {
    expect(shouldDemote({ level: level(0) }, [miss(day(3)), miss(day(5))])).toEqual(Option.none())
  })

  it("follows rules it is given", () => {
    const strict = { ...defaultDemotionRules, wrong: 3, days: 3 }
    const evidence = [miss(day(3)), miss(day(4)), miss(day(5))]
    expect(Option.isNone(shouldDemote(skill, evidence.slice(0, 2), strict))).toBe(true)
    expect(Option.isSome(shouldDemote(skill, evidence, strict))).toBe(true)
  })

  it("leaves the level decider as it is: a demotion is detected, never applied by itself", () => {
    const state = stateOf([enrolled, started, check({ outcome: "wrong" })])
    const result = decideLevelChange(state, {
      session,
      skillId: a,
      expectedLevel: level(0),
      to: level(0)
    })
    expect(result).toEqual(Result.succeed([]))
  })
})

describe("the delayed final", () => {
  it("is due 7 days after the final passes", () => {
    expect(Duration.toDays(DELAYED_FINAL_DELAY)).toBe(7)
    expect(delayedFinalDueAt(day(1, 15))).toEqual(day(8, 15))
  })

  it.effect("marks a course mastered only once a retention check passes a week on", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(DateTime.toEpochMillis(day(1, 9)))
      const finalAt = yield* DateTime.now
      expect(canMarkMastered(finalAt, null, finalAt)).toEqual(
        Result.fail(["a passed retention check on or after 2026-12-08T09:00:00.000Z"])
      )

      yield* TestClock.adjust(Duration.days(3))
      const early = yield* DateTime.now
      expect(Result.isFailure(canMarkMastered(finalAt, early, early))).toBe(true)

      yield* TestClock.adjust(Duration.days(4))
      const onTime = yield* DateTime.now
      expect(canMarkMastered(finalAt, onTime, onTime)).toEqual(Result.succeed(onTime))

      yield* TestClock.adjust(Duration.days(2))
      expect(canMarkMastered(finalAt, onTime, yield* DateTime.now)).toEqual(Result.succeed(onTime))
    })
  )

  it("needs a passed final, and refuses checks dated after now", () => {
    const now = day(20)
    expect(canMarkMastered(null, now, now)).toEqual(Result.fail(["a passed final"]))
    expect(canMarkMastered(day(21), null, now)).toEqual(Result.fail(["a passed final"]))
    expect(Result.isFailure(canMarkMastered(day(1), day(22), now))).toBe(true)
  })
})
