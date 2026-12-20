import { Context, Effect, Layer, Option, Redacted } from "effect"
import { Digest } from "effect/crypto"
import { AiError, type LanguageModel, type Model } from "effect/ai"
import { type ByoKey, byoKey as ownKey, noByoKey, SpendGovernance } from "@tutor/billing/governance"
import type { TokenCounts } from "@tutor/billing/pricing"
import type { SpendSnapshot, SpendSource } from "@tutor/billing/schema"
import type { LearnerId } from "@tutor/domain"
import { ClientMap, keyRef, PlatformKey } from "./clientMap.ts"
import { EntitlementGate } from "./entitlement.ts"
import { type AgentUse, type BudgetExhausted, type ByoKeyProblem, ByoKeyRejected, type NotEntitled } from "./errors.ts"

/** Who pays for a hosted call: the learner's own key, or our key under their paid plan. */
export type Payer = "byo" | "platform"

/** A model to call, and the terms it was granted on. */
export interface ModelGrant {
  readonly payer: Payer
  readonly model: Layer.Layer<LanguageModel.LanguageModel | Model.ModelName | Model.ProviderName>
  /** Asks to spend on one more use: free on the learner's own key, against the plan's budget on ours. */
  readonly charge: (use: AgentUse) => Effect.Effect<void, NotEntitled | BudgetExhausted>
  /** Counts what the tutor's own rounds spent, against the plan's budget when it was our key. */
  readonly recordUsage: (tokens: number) => Effect.Effect<void>
  /**
   * Counts any one call by what it was for, and says where that leaves the month's budget. Only a grant under
   * `SpendGovernance` has it, and then it is used for every call in place of `recordUsage`.
   */
  readonly record?: (source: SpendSource, tokens: TokenCounts) => Effect.Effect<SpendSnapshot>
  /** A model failure as the learner should hear it: their own key's refusal becomes `ByoKeyRejected`. */
  readonly refine: <E>(error: E) => E | ByoKeyRejected
}

/** The learner's own model key, decrypted in the Worker and never sent to a browser. */
export class ByoKeys extends Context.Service<
  ByoKeys,
  { readonly keyOf: (learnerId: LearnerId) => Effect.Effect<Option.Option<Redacted.Redacted<string>>> }
>()("@tutor/agent/modelAccess/ByoKeys") {
  static readonly none = Layer.succeed(ByoKeys, { keyOf: () => Effect.succeedNone })
}

/** The shape of an Anthropic key: anything else is refused before a request is made with it. */
const KEY_SHAPE = /^sk-ant-[A-Za-z0-9_-]{16,256}$/

/** Why the provider refused the learner's own key, if that is what it did. */
export const byoProblemOf = (error: AiError.AiError): Option.Option<ByoKeyProblem> => {
  const { reason } = error
  if (reason._tag === "QuotaExhaustedError") return Option.some("out_of_credit")
  if (reason._tag !== "AuthenticationError") return Option.none()
  return Option.some(
    reason.kind === "ExpiredKey" ? "expired" : reason.kind === "InsufficientPermissions" ? "forbidden" : "invalid"
  )
}

const refineByo = <E>(error: E): E | ByoKeyRejected =>
  AiError.isAiError(error)
    ? Option.match(byoProblemOf(error), { onNone: () => error, onSome: (problem) => new ByoKeyRejected({ problem }) })
    : error

const isKey = (key: Redacted.Redacted<string>) => KEY_SHAPE.test(Redacted.value(key))

/** A grant on the learner's own key: it costs us nothing, so nothing is asked and nothing is counted. */
const onTheirKey = (model: ModelGrant["model"]): ModelGrant => ({
  payer: "byo",
  model,
  charge: () => Effect.void,
  recordUsage: () => Effect.void,
  refine: refineByo
})

/** The model behind each key, and our own key if this server has one. */
const models = Effect.gen(function* () {
  const clients = yield* ClientMap
  const platformKey = yield* PlatformKey
  const digest = yield* Digest.Digest
  const modelFor = (key: Redacted.Redacted<string>) =>
    Effect.map(keyRef(key), (ref) => ({ model: clients.get(ref), name: ref.model })).pipe(
      Effect.provideService(Digest.Digest, digest)
    )
  const ours = Effect.suspend(() =>
    Option.match(platformKey, {
      onNone: () => Effect.die(new Error("The hosted agent has no platform key here.")),
      onSome: modelFor
    })
  )
  return { modelFor, ours }
})

/**
 * Grants a model for a hosted call. A learner with their own key always gets that key, and only that key: if it is
 * malformed or the provider refuses it, the call fails with `ByoKeyRejected` and never moves to ours. Only a learner
 * with no key of their own reaches our key, and only through the plan's budget.
 */
export class ModelAccess extends Context.Service<
  ModelAccess,
  {
    readonly grant: (
      learnerId: LearnerId,
      byoKey: Option.Option<Redacted.Redacted<string>>,
      use: AgentUse
    ) => Effect.Effect<ModelGrant, ByoKeyRejected | NotEntitled | BudgetExhausted>
  }
>()("@tutor/agent/modelAccess") {
  /** Over `EntitlementGate`, which counts tokens: for tests and local work. */
  static readonly layer = Layer.effect(
    ModelAccess,
    Effect.gen(function* () {
      const gate = yield* EntitlementGate
      const { modelFor, ours } = yield* models

      const grant = Effect.fn("ModelAccess.grant")(function* (
        learnerId: LearnerId,
        byoKey: Option.Option<Redacted.Redacted<string>>,
        use: AgentUse
      ) {
        if (Option.isSome(byoKey)) {
          if (!isKey(byoKey.value)) return yield* new ByoKeyRejected({ problem: "malformed" })
          return onTheirKey((yield* modelFor(byoKey.value)).model)
        }
        yield* gate.checkBudget(learnerId, use)
        const { model } = yield* ours
        return {
          payer: "platform",
          model,
          charge: (next: AgentUse) => Effect.asVoid(gate.checkBudget(learnerId, next)),
          recordUsage: (tokens: number) => gate.recordUsage(learnerId, tokens),
          refine: <E>(error: E) => error
        } satisfies ModelGrant
      })

      return ModelAccess.of({ grant })
    })
  )

  /** Over `SpendGovernance`, which counts every call's cost against the paid plan's month: the deployed one. */
  static readonly governed = Layer.effect(
    ModelAccess,
    Effect.gen(function* () {
      const governance = yield* SpendGovernance
      const { modelFor, ours } = yield* models

      const grant = Effect.fn("ModelAccess.grant")(function* (
        learnerId: LearnerId,
        byoKey: Option.Option<Redacted.Redacted<string>>,
        use: AgentUse
      ) {
        const standing: ByoKey = Option.match(byoKey, {
          onNone: () => noByoKey,
          onSome: (key) => (isKey(key) ? ownKey : { _tag: "Rejected", problem: "malformed" })
        })
        const payer = yield* governance.authorize(learnerId, standing, use)
        if (Option.isSome(byoKey)) return onTheirKey((yield* modelFor(byoKey.value)).model)
        const { model, name } = yield* ours
        return {
          payer,
          model,
          // With no key of their own there is none to refuse.
          charge: (next: AgentUse) =>
            governance
              .authorize(learnerId, noByoKey, next)
              .pipe(Effect.catchTag("ByoKeyRejected", Effect.die), Effect.asVoid),
          recordUsage: () => Effect.void,
          record: (source: SpendSource, tokens: TokenCounts) =>
            governance.record({ learnerId, payer, source, model: name, tokens }),
          refine: <E>(error: E) => error
        } satisfies ModelGrant
      })

      return ModelAccess.of({ grant })
    })
  )
}
