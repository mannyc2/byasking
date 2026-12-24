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
import { type Evidence, type EventRecord, findSkill, levelMoves, localDay, project } from "../src/index.ts"
import { a, check, course, day, enrolled, level, record, rules, started, uuid } from "./fixtures.ts"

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

  it("starts the count again at an unprompted correct answer", () => {
    const right = miss(day(4, 10), { outcome: "correct" })
    expect(shouldDemote(skill, [miss(day(3)), right, miss(day(5))])).toEqual(Option.none())
    expect(Option.isSome(shouldDemote(skill, [miss(day(3)), right, miss(day(5)), miss(day(6))]))).toBe(true)
    // Being helped to it isn't getting it back.
    expect(Option.isSome(shouldDemote(skill, [miss(day(3)), { ...right, prompted: true }, miss(day(5))]))).toBe(true)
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
})

describe("a level lowered by its checks", () => {
  const wrong = (n: number) => check({ checkId: uuid(900 + n), outcome: "wrong" })
  const records: ReadonlyArray<EventRecord> = [
    record(1, enrolled),
    record(2, started),
    record(3, {
      _tag: "LevelChanged",
      courseId: course,
      skillId: a,
      from: level(0),
      to: level(3),
      reason: "placement"
    }),
    record(4, wrong(1), day(3)),
    record(5, wrong(2), day(4))
  ]
  const skillOf = (log: ReadonlyArray<EventRecord>) => Option.getOrThrow(findSkill(project(log, rules), course, a))
  const moves = (log: ReadonlyArray<EventRecord>) => levelMoves(log.slice(2), { courseId: course, skillId: a }, "UTC")

  it("comes down one at the second miss, and starts its evidence over", () => {
    expect(skillOf(records.slice(0, 4)).level).toBe(3)
    expect(skillOf(records)).toMatchObject({ level: 2, evidence: [] })
    expect(skillOf([...records, record(6, wrong(3), day(5))]).level).toBe(2)
  })

  it("goes back up when one of the misses is voided", () => {
    const voided = record(6, { _tag: "CheckVoided", checkId: uuid(901), courseId: course, skillId: a }, day(5))
    expect(skillOf([...records, voided])).toMatchObject({ level: 3, evidence: [{ at: day(4) }] })
    expect(moves([...records, voided])).toHaveLength(1)
  })

  it("is in the skill's history beside the changes someone asked for", () => {
    expect(moves(records)).toEqual([
      { at: day(1), from: 0, to: 3, reason: "placement" },
      { at: day(4), from: 3, to: 2, reason: "missed_checks" }
    ])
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
