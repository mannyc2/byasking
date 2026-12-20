/**
 * Who pays for a hosted call, and how much of the month's budget is left. A learner's own key is kept strictly apart:
 * while they have one, every call runs on it, costs us nothing and touches no budget, and when it is refused the call
 * stops. Nothing here ever answers a refused key with ours.
 */
import { Config, Context, DateTime, Effect, Layer, Option } from "effect"
import type { LearnerId } from "@tutor/domain"
import { BillingRepo } from "./db/repo.ts"
import { type AgentUse, BudgetExhausted, type ByoKeyProblem, ByoKeyRejected, NotEntitled } from "./errors.ts"
import { costOf, type TokenCounts } from "./pricing.ts"
import {
  isPaidUp,
  MICRO_CENTS_PER_CENT,
  type MonthlyUsage,
  periodAt,
  planOf,
  type PlanSummary,
  snapshotOf,
  SpendSource,
  type SpendSnapshot,
  type SourceUsage,
  MicroCents
} from "./schema.ts"

/** Who pays for a hosted call: the learner's own key, or ours under their paid plan. */
export type Payer = "byo" | "platform"

/** The learner's own model key, as far as paying goes. */
export type ByoKey =
  | { readonly _tag: "None" }
  | { readonly _tag: "Configured" }
  /** There is one, and it was refused. It is still theirs to fix, so it never counts as none. */
  | { readonly _tag: "Rejected"; readonly problem: ByoKeyProblem }

export const noByoKey: ByoKey = { _tag: "None" }
export const byoKey: ByoKey = { _tag: "Configured" }

/** What one model call used, and on whose key. */
export interface ModelCall {
  readonly learnerId: LearnerId
  readonly payer: Payer
  readonly source: SpendSource
  readonly model: string
  readonly tokens: TokenCounts
}

export const DEFAULT_PRO_CAP_CENTS = 500

/** What the paid plan's monthly budget for our model is. A Reference, so tests and local tools need not provide it. */
export const ProBudget = Context.Reference<{ readonly capMicroCents: number }>("@tutor/billing/governance/ProBudget", {
  defaultValue: () => ({ capMicroCents: DEFAULT_PRO_CAP_CENTS * MICRO_CENTS_PER_CENT })
})

/** The budget from `BILLING_PRO_CAP_CENTS`, or five dollars. */
export const proBudgetFromConfig = Layer.effect(
  ProBudget,
  Effect.map(Config.Int("BILLING_PRO_CAP_CENTS").pipe(Config.withDefault(DEFAULT_PRO_CAP_CENTS)), (cents) => ({
    capMicroCents: Math.max(0, cents) * MICRO_CENTS_PER_CENT
  }))
)

/** The learner's plan and the month's spend, in real time: every check reads the ledger. */
export class SpendGovernance extends Context.Service<
  SpendGovernance,
  {
    /** Says who pays for the next call, or why it can't run. Asked before every call, so a spent budget stops the next. */
    readonly authorize: (
      learnerId: LearnerId,
      key: ByoKey,
      use: AgentUse
    ) => Effect.Effect<Payer, ByoKeyRejected | NotEntitled | BudgetExhausted>
    /** Counts a call once it is over, and says where that leaves the budget. A call on their own key changes nothing. */
    readonly record: (call: ModelCall) => Effect.Effect<SpendSnapshot>
    readonly snapshot: (learnerId: LearnerId, key: ByoKey) => Effect.Effect<SpendSnapshot>
    readonly usage: (learnerId: LearnerId, key: ByoKey) => Effect.Effect<MonthlyUsage>
    readonly plan: (learnerId: LearnerId, key: ByoKey) => Effect.Effect<PlanSummary>
  }
>()("@tutor/billing/governance/SpendGovernance") {
  static readonly layer = Layer.effect(
    SpendGovernance,
    Effect.gen(function* () {
      const repo = yield* BillingRepo
      const { capMicroCents } = yield* ProBudget

      /** The subscription, the month and what's left of it, read together. */
      const standing = Effect.fnUntraced(function* (learnerId: LearnerId, key: ByoKey) {
        const period = periodAt(yield* DateTime.now)
        const [subscription, used] = yield* Effect.all(
          [repo.subscriptionOf(learnerId), repo.monthSpend(learnerId, period.monthKey)],
          { concurrency: "unbounded" }
        )
        const status = Option.getOrNull(Option.map(subscription, (s) => s.status))
        const spend = snapshotOf({
          monthKey: period.monthKey,
          used,
          cap: isPaidUp(status) ? capMicroCents : 0,
          byoActive: key._tag !== "None"
        })
        return { period, subscription, status, spend }
      })

      const authorize = Effect.fn("SpendGovernance.authorize")(function* (
        learnerId: LearnerId,
        key: ByoKey,
        use: AgentUse
      ): Effect.fn.Return<Payer, ByoKeyRejected | NotEntitled | BudgetExhausted> {
        // Their key is settled before the plan is even looked at, so no plan can stand in for it.
        if (key._tag === "Rejected") return yield* new ByoKeyRejected({ problem: key.problem })
        if (key._tag === "Configured") return "byo"
        const { period, spend, status } = yield* standing(learnerId, key)
        if (!isPaidUp(status)) return yield* new NotEntitled({ use, ...(status === null ? {} : { status }) })
        // Compared here rather than read from `exhausted`, so a budget set to nothing also stops the call.
        if (spend.usedMicroCents >= spend.capMicroCents) {
          return yield* new BudgetExhausted({ use, capMicroCents: spend.capMicroCents, resetsAt: period.endsAt })
        }
        return "platform"
      })

      const snapshot = Effect.fn("SpendGovernance.snapshot")(function* (learnerId: LearnerId, key: ByoKey) {
        return (yield* standing(learnerId, key)).spend
      })

      const record = Effect.fn("SpendGovernance.record")(function* (call: ModelCall) {
        const { learnerId, model, payer, source, tokens } = call
        if (payer === "byo") return yield* snapshot(learnerId, byoKey)
        yield* repo.addUsage({
          learnerId,
          source,
          model,
          inputTokens: tokens.input,
          outputTokens: tokens.output,
          microCents: costOf(model, tokens),
          occurredAt: yield* DateTime.now
        })
        return yield* snapshot(learnerId, noByoKey)
      })

      const usage = Effect.fn("SpendGovernance.usage")(function* (learnerId: LearnerId, key: ByoKey) {
        const { period, spend } = yield* standing(learnerId, key)
        const spent = yield* repo.monthUsage(learnerId, period.monthKey)
        const sources = SpendSource.literals.map(
          (source): SourceUsage =>
            spent.find((row) => row.source === source) ?? {
              source,
              calls: 0,
              inputTokens: 0,
              outputTokens: 0,
              microCents: MicroCents.make(0)
            }
        )
        return { period, spend, sources }
      })

      const plan = Effect.fn("SpendGovernance.plan")(function* (learnerId: LearnerId, key: ByoKey) {
        const { period, spend, status, subscription } = yield* standing(learnerId, key)
        return {
          plan: planOf(status),
          status,
          currentPeriodEnd: Option.getOrNull(Option.map(subscription, (s) => s.currentPeriodEnd)),
          cancelAtPeriodEnd: Option.exists(subscription, (s) => s.cancelAtPeriodEnd),
          manageable: Option.isSome(subscription),
          period,
          spend
        }
      })

      return SpendGovernance.of({ authorize, record, snapshot, usage, plan })
    })
  )
}
