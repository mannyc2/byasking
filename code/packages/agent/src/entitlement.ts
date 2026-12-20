import { Context, DateTime, Effect, HashMap, Layer, Option, Ref } from "effect"
import type { LearnerId } from "@tutor/domain"
import { type AgentUse, BudgetExhausted, NotEntitled } from "./errors.ts"

/** Where a learner stands against this month's budget for our model. */
export interface BudgetStatus {
  readonly usedTokens: number
  readonly limitTokens: number
  /** 80% or more is spent: the page says so before the budget stops the tutor. */
  readonly warn: boolean
}

/** The share of the budget after which the page warns. */
export const WARN_AT = 0.8

/**
 * Who may spend our model's tokens. Only hosted calls paid by our key come here: a learner's own key and their own
 * agent over MCP are free to us, so they never ask (decided 2026-12-16). Beats, grades and turns on our key need the
 * paid plan, within a monthly token budget.
 */
export class EntitlementGate extends Context.Service<
  EntitlementGate,
  {
    /** Refuses when the learner has no paid plan, or has spent this month's budget. */
    readonly checkBudget: (
      learnerId: LearnerId,
      use: AgentUse
    ) => Effect.Effect<BudgetStatus, NotEntitled | BudgetExhausted>
    /** Counts tokens spent on our key against this month's budget. */
    readonly recordUsage: (learnerId: LearnerId, tokens: number) => Effect.Effect<void>
  }
>()("@tutor/agent/entitlement/EntitlementGate") {
  /**
   * A gate held in memory: the learners on the paid plan and one monthly budget for each. For tests and local work;
   * the deployed gate keeps its counts in the learner's object beside its other limits.
   */
  static readonly memory = (options: { readonly paid: ReadonlyArray<LearnerId>; readonly monthlyTokens: number }) =>
    Layer.effect(
      EntitlementGate,
      Effect.gen(function* () {
        const spent = yield* Ref.make(HashMap.empty<string, number>())
        const paid = new Set<string>(options.paid)
        const month = Effect.map(DateTime.now, (now) => DateTime.formatIsoDateUtc(now).slice(0, 7))
        const keyOf = (learnerId: LearnerId) => Effect.map(month, (m) => `${learnerId}:${m}`)

        const checkBudget = Effect.fn("EntitlementGate.checkBudget")(function* (learnerId: LearnerId, use: AgentUse) {
          if (!paid.has(learnerId)) return yield* new NotEntitled({ use })
          const key = yield* keyOf(learnerId)
          const usedTokens = Option.getOrElse(HashMap.get(yield* Ref.get(spent), key), () => 0)
          if (usedTokens >= options.monthlyTokens) {
            return yield* new BudgetExhausted({ use, limitTokens: options.monthlyTokens })
          }
          return { usedTokens, limitTokens: options.monthlyTokens, warn: usedTokens >= WARN_AT * options.monthlyTokens }
        })

        const recordUsage = Effect.fn("EntitlementGate.recordUsage")(function* (learnerId: LearnerId, tokens: number) {
          const key = yield* keyOf(learnerId)
          yield* Ref.update(spent, (all) =>
            HashMap.set(all, key, Option.getOrElse(HashMap.get(all, key), () => 0) + Math.max(0, tokens))
          )
        })

        return EntitlementGate.of({ checkBudget, recordUsage })
      })
    )

  /** Nobody is on the paid plan: only a learner's own key reaches the model. */
  static readonly byoOnly = EntitlementGate.memory({ paid: [], monthlyTokens: 0 })
}
