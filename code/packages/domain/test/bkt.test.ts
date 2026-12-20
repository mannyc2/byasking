import { describe, expect, it } from "@effect/vitest"
import { DateTime, Result, Schema } from "effect"
import { bktMastery, bktStep, checkBktParams, credit, defaultBktParams } from "../src/bkt.ts"
import { type Evidence, Outcome } from "../src/index.ts"
import { day } from "./fixtures.ts"

const ev = (outcome: Evidence["outcome"], hour: number, prompted = false): Evidence => {
  const at = DateTime.add(day(10), { hours: hour })
  return { kind: "practice", outcome, prompted, day: DateTime.formatIsoDateUtc(at), at }
}

const Checks = Schema.Array(
  Schema.Struct({
    outcome: Outcome,
    prompted: Schema.Boolean,
    hour: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 500 }))
  })
).check(Schema.isMaxLength(20))

describe("bktMastery", () => {
  it("starts from the prior with no checks", () => {
    expect(bktMastery([])).toEqual({ pKnown: defaultBktParams.pInit, trajectory: [] })
  })

  it("rises with right answers and falls with wrong ones", () => {
    const right = bktMastery([ev("correct", 0), ev("correct", 1), ev("correct", 30)])
    expect(right.trajectory.map((p) => p.pKnown)).toEqual(
      right.trajectory.map((p) => p.pKnown).toSorted((a, b) => a - b)
    )
    expect(right.pKnown).toBeGreaterThan(0.9)
    const after = bktMastery([ev("correct", 0), ev("correct", 1), ev("correct", 30), ev("wrong", 40)])
    expect(after.pKnown).toBeLessThan(right.pKnown)
  })

  it("matches the textbook update for one right answer", () => {
    const { pGuess, pInit, pSlip, pTransit } = defaultBktParams
    const posterior = (pInit * (1 - pSlip)) / (pInit * (1 - pSlip) + (1 - pInit) * pGuess)
    expect(bktStep(pInit, { outcome: "correct", prompted: false }, defaultBktParams)).toBeCloseTo(
      posterior + (1 - posterior) * pTransit,
      12
    )
  })

  it("counts a prompted or partial answer as half right", () => {
    expect(credit({ outcome: "correct", prompted: false })).toBe(1)
    expect(credit({ outcome: "correct", prompted: true })).toBe(0.5)
    expect(credit({ outcome: "partial", prompted: false })).toBe(0.5)
    expect(credit({ outcome: "wrong", prompted: false })).toBe(0)
    const prompted = bktMastery([ev("correct", 0, true)]).pKnown
    expect(prompted).toBeLessThan(bktMastery([ev("correct", 0)]).pKnown)
    expect(prompted).toBeGreaterThan(bktMastery([ev("wrong", 0)]).pKnown)
  })

  it("takes checks in the order they happened, whatever order they come in", () => {
    const checks = [ev("wrong", 5), ev("correct", 0), ev("correct", 50)]
    const estimate = bktMastery(checks)
    expect(estimate.trajectory.map((p) => p.outcome)).toEqual(["correct", "wrong", "correct"])
    expect(bktMastery([...checks].reverse())).toEqual(estimate)
  })

  it.prop("stays a probability, and gives one point per check", [Checks], ([checks]) => {
    const { pKnown, trajectory } = bktMastery(checks.map(({ hour, outcome, prompted }) => ev(outcome, hour, prompted)))
    return (
      trajectory.length === checks.length &&
      [pKnown, ...trajectory.map((p) => p.pKnown)].every((p) => p >= 0 && p <= 1 && Number.isFinite(p))
    )
  })

  it("refuses parameters it can't learn from, and falls back to the defaults", () => {
    expect(Result.isSuccess(checkBktParams(defaultBktParams))).toBe(true)
    const bad = { pInit: 0, pTransit: 1.2, pSlip: 0.6, pGuess: 0.5 }
    expect(Result.getFailure(checkBktParams(bad))).toEqual(
      expect.objectContaining({
        value: ["pInit must be between 0 and 1, not 0", "pTransit must be between 0 and 1, not 1.2"]
      })
    )
    expect(Result.isFailure(checkBktParams({ ...defaultBktParams, pSlip: 0.6, pGuess: 0.5 }))).toBe(true)
    const checks = [ev("correct", 0), ev("wrong", 30)]
    expect(bktMastery(checks, bad)).toEqual(bktMastery(checks))
  })
})
