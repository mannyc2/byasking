import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, DateTime, Effect, Result, Schema } from "effect"
import {
  canRaise,
  CheckKind,
  checkTimeZone,
  defaultMasteryRules,
  type Evidence,
  Level,
  localDay,
  MasteryPolicy,
  Outcome,
  rating
} from "../src/index.ts"
import { day, failureOf, level } from "./fixtures.ts"

/** A correct, unprompted practice check at a moment, dated in UTC unless told otherwise. */
const ev = (over: Partial<Evidence> = {}, at = day(14)): Evidence => ({
  kind: "practice",
  outcome: "correct",
  prompted: false,
  day: DateTime.formatIsoDateUtc(at),
  at,
  ...over
})
const Evidences = Arbitrary.array(
  Arbitrary.map(
    Arbitrary.schema(
      Schema.Struct({
        kind: CheckKind,
        outcome: Outcome,
        prompted: Schema.Boolean,
        hour: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 72 }))
      })
    ),
    ({ hour, ...check }) => ev(check, DateTime.add(day(14), { hours: hour }))
  ),
  { maxLength: 8 }
)
const laterDay = "a correct check on a later day, at least 12 hours after the first"

describe("canRaise", () => {
  it("needs two correct checks, one unprompted, and says what is left", () => {
    expect(canRaise(level(0), [ev({ prompted: true })])).toEqual(
      Result.fail(["1 more correct check", "1 more unprompted correct check"])
    )
    expect(canRaise(level(0), [ev(), ev({ prompted: true })])).toEqual(Result.succeed(1))
  })
  it("needs a later day for level 4", () => {
    expect(canRaise(level(3), [ev(), ev()])).toEqual(Result.fail([laterDay]))
    expect(canRaise(level(3), [ev({}, day(14, 18)), ev({}, day(15, 9))])).toEqual(Result.succeed(4))
  })
  it("needs an edge case and a teachback for level 5", () => {
    expect(canRaise(level(4), [ev({}, day(14)), ev({}, day(16))])).toEqual(
      Result.fail(["a correct edge_case check", "a correct teachback check"])
    )
    expect(canRaise(level(4), [ev({ kind: "edge_case" }, day(14)), ev({ kind: "teachback" }, day(16))])).toEqual(
      Result.succeed(5)
    )
  })

  describe("counts a later day only when the checks show one", () => {
    it("not from the clock: checks late one evening are still one day's, the morning after", () => {
      const evening = [
        ev({}, DateTime.add(day(14, 23), { minutes: 58 })),
        ev({}, DateTime.add(day(14, 23), { minutes: 59 }))
      ]
      expect(canRaise(level(3), evening)).toEqual(Result.fail([laterDay]))
    })
    it("not from a midnight: a minute either side of it isn't two days' use", () => {
      const midnight = [
        ev({}, DateTime.add(day(14, 23), { minutes: 59 })),
        ev({}, DateTime.add(day(15, 0), { minutes: 1 }))
      ]
      expect(canRaise(level(3), midnight)).toEqual(Result.fail([laterDay]))
    })
    it("not from a time zone: a second apart, dated in two zones, is still one sitting", () => {
      const first = day(14, 20)
      const second = DateTime.add(first, { seconds: 1 })
      const zoned = [ev({ day: localDay(first, "UTC") }, first), ev({ day: localDay(second, "Asia/Tokyo") }, second)]
      expect(zoned.map((e) => e.day)).toEqual(["2026-12-14", "2026-12-15"])
      expect(canRaise(level(3), zoned)).toEqual(Result.fail([laterDay]))
    })
    it("from practice on one day and again on the next", () => {
      expect(canRaise(level(3), [ev({}, day(14, 20)), ev({}, day(15, 8))])).toEqual(Result.succeed(4))
      expect(canRaise(level(3), [ev({}, day(15, 8)), ev({}, day(14, 20)), ev({ outcome: "wrong" }, day(16))])).toEqual(
        Result.succeed(4)
      )
    })
  })

  it.prop("never raises past the top, or by more than one", [Level, Evidences], ([from, evidence]) =>
    Result.match(canRaise(from, evidence), {
      onFailure: (missing) => missing.length > 0,
      onSuccess: (to) => to === from + 1 && to <= 5
    })
  )
  it.prop(
    "more evidence never takes an earned raise away",
    [Level, Evidences, Evidences],
    ([from, some, more]) =>
      Result.isFailure(canRaise(from, some)) || Result.isSuccess(canRaise(from, [...some, ...more]))
  )
  it.prop("wrong and partial checks count for nothing", [Level, Evidences], ([from, evidence]) => {
    expect(canRaise(from, evidence)).toEqual(
      canRaise(
        from,
        evidence.filter((e) => e.outcome === "correct")
      )
    )
  })
})

describe("MasteryPolicy", () => {
  it.effect("has default rules, and an experiment can swap them", () =>
    Effect.gen(function* () {
      expect(yield* MasteryPolicy).toBe(defaultMasteryRules)
      const lenient = { ...defaultMasteryRules, raises: [{ correct: 1, unprompted: 0, otherDay: false, kinds: [] }] }
      const rules = yield* MasteryPolicy.pipe(Effect.provideService(MasteryPolicy, lenient))
      expect(canRaise(level(0), [ev({ prompted: true })], rules)).toEqual(Result.succeed(1))
      expect(canRaise(level(1), [], rules)).toEqual(Result.fail(["nothing: level 1 is the top"]))
    })
  )
})

describe("rating", () => {
  const base = { outcome: "correct", prompted: false, confidence: null, targetLevel: level(2) } as const
  it("maps a check to a schedule rating", () => {
    expect(rating({ ...base, outcome: "wrong", confidence: "high" }, level(0))).toBe("again")
    expect(rating({ ...base, outcome: "partial" }, level(0))).toBe("hard")
    expect(rating({ ...base, prompted: true, confidence: "high" }, level(0))).toBe("hard")
    expect(rating({ ...base, confidence: "high" }, level(2))).toBe("easy")
    expect(rating({ ...base, confidence: "high" }, level(3))).toBe("good")
    expect(rating(base, level(0))).toBe("good")
  })
})

describe("localDay", () => {
  it("uses the learner's zone, and UTC for a zone it doesn't know", () => {
    expect(localDay(day(16, 2), "America/New_York")).toBe("2026-12-15")
    expect(localDay(day(16, 2), "Asia/Tokyo")).toBe("2026-12-16")
    expect(localDay(day(16, 2), "Mars/Olympus")).toBe("2026-12-16")
  })
})

describe("checkTimeZone", () => {
  it("takes an IANA zone, and refuses anything else as the time zone it was sent as", () => {
    expect(checkTimeZone("Europe/Paris")).toEqual(Result.succeed("Europe/Paris"))
    expect(failureOf(checkTimeZone("Mars/Olympus"))).toMatchObject({
      field: "timeZone",
      reason: "it isn't an IANA time zone such as Europe/Paris"
    })
  })
})
