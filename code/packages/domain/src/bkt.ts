import { Array as Arr, DateTime, Order, Result } from "effect"
import type { Outcome } from "./check.ts"
import type { Evidence } from "./policy.ts"

/**
 * Bayesian Knowledge Tracing, for the history view only: it estimates how likely the learner is to know a skill, and it
 * never decides a level (levels come from `canRaise`). Each check updates the estimate by Bayes' rule, then the
 * learner may learn from the practice itself.
 */
export interface BktParams {
  /** Known before the first check. */
  readonly pInit: number
  /** Learnt from one check's practice, when not known before it. */
  readonly pTransit: number
  /** Answered wrong though known. */
  readonly pSlip: number
  /** Answered right though not known. */
  readonly pGuess: number
}

/** Common starting values for a skill nobody has fitted yet. */
export const defaultBktParams: BktParams = { pInit: 0.2, pTransit: 0.15, pSlip: 0.1, pGuess: 0.2 }

export interface BktPoint {
  readonly at: DateTime.Utc
  readonly outcome: Outcome
  /** The estimate once this check is counted. */
  readonly pKnown: number
}

export interface BktEstimate {
  /** The estimate after every check, from 0 to 1. */
  readonly pKnown: number
  /** One point per check, oldest first, for a curve. */
  readonly trajectory: ReadonlyArray<BktPoint>
}

/**
 * Parameters BKT can learn from: probabilities strictly between 0 and 1, and a slip and a guess that leave a right
 * answer more likely from someone who knows the skill than from someone who doesn't.
 */
export const checkBktParams = (params: BktParams): Result.Result<BktParams, ReadonlyArray<string>> => {
  const problems = (["pInit", "pTransit", "pSlip", "pGuess"] as const).flatMap((name) => {
    const p = params[name]
    return Number.isFinite(p) && p > 0 && p < 1 ? [] : [`${name} must be between 0 and 1, not ${p}`]
  })
  if (problems.length === 0 && params.pSlip + params.pGuess >= 1) {
    problems.push("pSlip and pGuess must add up to less than 1, or a right answer says nothing")
  }
  return problems.length === 0 ? Result.succeed(params) : Result.fail(problems)
}

/**
 * How much a check counts as a right answer. A prompted right answer and a partial one are half right: the learner
 * got there with help, or got part of it.
 */
export const credit = (evidence: Pick<Evidence, "outcome" | "prompted">): number =>
  evidence.outcome === "wrong" ? 0 : evidence.outcome === "partial" || evidence.prompted ? 0.5 : 1

const clamp01 = (p: number) => Math.min(1, Math.max(0, p))

/** One check: the posterior from the evidence (a right and a wrong answer weighed by credit), then learning. */
export const bktStep = (
  pKnown: number,
  evidence: Pick<Evidence, "outcome" | "prompted">,
  params: BktParams
): number => {
  const { pGuess, pSlip, pTransit } = params
  const right = (pKnown * (1 - pSlip)) / (pKnown * (1 - pSlip) + (1 - pKnown) * pGuess)
  const wrong = (pKnown * pSlip) / (pKnown * pSlip + (1 - pKnown) * (1 - pGuess))
  const c = credit(evidence)
  const posterior = c * right + (1 - c) * wrong
  return clamp01(posterior + (1 - posterior) * pTransit)
}

const byTime = Order.mapInput(Order.Number, (e: Evidence) => DateTime.toEpochMillis(e.at))

/**
 * The BKT estimate over a skill's checks, taken in the order they happened. Pure: the same checks always give the
 * same estimate. Parameters that fail `checkBktParams` fall back to the defaults rather than give a meaningless curve.
 */
export const bktMastery = (evidence: ReadonlyArray<Evidence>, params: BktParams = defaultBktParams): BktEstimate => {
  const used = Result.getOrElse(checkBktParams(params), () => defaultBktParams)
  const trajectory = Arr.sort(evidence, byTime).reduce<ReadonlyArray<BktPoint>>(
    (points, e) => [
      ...points,
      { at: e.at, outcome: e.outcome, pKnown: bktStep(points.at(-1)?.pKnown ?? used.pInit, e, used) }
    ],
    []
  )
  return { pKnown: trajectory.at(-1)?.pKnown ?? used.pInit, trajectory }
}
