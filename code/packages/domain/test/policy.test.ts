import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Effect, Result, Schema } from "effect"
import {
  canRaise,
  CheckKind,
  defaultMasteryRules,
  type Evidence,
  isTimeZone,
  Level,
  localDay,
  MasteryPolicy,
  Outcome,
  rating
} from "../src/index.ts"
import { day, level } from "./fixtures.ts"

const today = "2026-12-16"
const ev = (over: Partial<Evidence> = {}): Evidence => ({
  kind: "practice",
  outcome: "correct",
  prompted: false,
  day: "2026-12-14",
  ...over
})
const Evidences = Arbitrary.array(
  Arbitrary.schema(
    Schema.Struct({
      kind: CheckKind,
      outcome: Outcome,
      prompted: Schema.Boolean,
      day: Schema.Literals([today, "2026-12-14"])
    })
  ),
  { maxLength: 8 }
)

describe("canRaise", () => {
  it("needs two correct checks, one unprompted, and says what is left", () => {
    expect(canRaise(level(0), [ev({ prompted: true })], today)).toEqual(
      Result.fail(["1 more correct check", "1 more unprompted correct check"])
    )
    expect(canRaise(level(0), [ev(), ev({ prompted: true })], today)).toEqual(Result.succeed(1))
  })
  it("needs a different day for level 4", () => {
    expect(canRaise(level(3), [ev({ day: today }), ev({ day: today })], today)).toEqual(
      Result.fail(["a correct check on a different day"])
    )
    expect(canRaise(level(3), [ev(), ev({ day: today })], today)).toEqual(Result.succeed(4))
  })
  it("needs an edge case and a teachback for level 5", () => {
    expect(canRaise(level(4), [ev(), ev()], today)).toEqual(
      Result.fail(["a correct edge_case check", "a correct teachback check"])
    )
    expect(canRaise(level(4), [ev({ kind: "edge_case" }), ev({ kind: "teachback" })], today)).toEqual(Result.succeed(5))
  })

  it.prop("never raises past the top, or by more than one", [Level, Evidences], ([from, evidence]) =>
    Result.match(canRaise(from, evidence, today), {
      onFailure: (missing) => missing.length > 0,
      onSuccess: (to) => to === from + 1 && to <= 5
    })
  )
  it.prop(
    "more evidence never takes an earned raise away",
    [Level, Evidences, Evidences],
    ([from, some, more]) =>
      Result.isFailure(canRaise(from, some, today)) || Result.isSuccess(canRaise(from, [...some, ...more], today))
  )
  it.prop("wrong and partial checks count for nothing", [Level, Evidences], ([from, evidence]) => {
    expect(canRaise(from, evidence, today)).toEqual(
      canRaise(
        from,
        evidence.filter((e) => e.outcome === "correct"),
        today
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
      expect(canRaise(level(0), [ev({ prompted: true })], today, rules)).toEqual(Result.succeed(1))
      expect(canRaise(level(1), [], today, rules)).toEqual(Result.fail(["nothing: level 1 is the top"]))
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
    expect([isTimeZone("Europe/Paris"), isTimeZone("Mars/Olympus")]).toEqual([true, false])
  })
})
