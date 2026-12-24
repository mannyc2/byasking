import { Context, Effect, Layer, Option, Redacted } from "effect"
import { Digest } from "effect/crypto"
import { AiError, type LanguageModel, type Model } from "effect/ai"
import { type ByoKey, byoKey as ownKey, noByoKey, SpendGovernance } from "@tutor/billing/governance"
import type { TokenCounts } from "@tutor/billing/pricing"
import type { Payer, SpendSnapshot, SpendSource } from "@tutor/billing/schema"
import type { LearnerId } from "@tutor/domain"
import { ClientMap, keyRef, PlatformKey } from "./clientMap.ts"
import { type AgentUse, type BudgetExhausted, type ByoKeyProblem, ByoKeyRejected, type NotEntitled } from "./errors.ts"

/** A model to call, and the terms it was granted on. */
export interface ModelGrant {
  /** The learner's own key, or ours: under their paid plan, or for their free lesson. */
  readonly payer: Payer
  readonly model: Layer.Layer<LanguageModel.LanguageModel | Model.ModelName | Model.ProviderName>
  /** Asks to spend on one more use: always granted on the learner's own key, against what's left on ours. */
  readonly charge: (use: AgentUse) => Effect.Effect<void, NotEntitled | BudgetExhausted>
  /** Counts any one call by what it was for. On our key it says where that leaves the month's budget. */
  readonly record: (source: SpendSource, tokens: TokenCounts) => Effect.Effect<Option.Option<SpendSnapshot>>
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
  record: () => Effect.succeedNone,
  refine: refineByo
})

/**
 * Grants a model for a hosted call. A learner with their own key always gets that key, and only that key: if it is
 * malformed or the provider refuses it, the call fails with `ByoKeyRejected` and never moves to ours. Only a learner
 * with no key of their own reaches our key, and only through the plan's budget or what they have free.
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
  /** Over `SpendGovernance`, which counts every call's cost against the paid plan's month. */
  static readonly layer = Layer.effect(
    ModelAccess,
    Effect.gen(function* () {
      const governance = yield* SpendGovernance
      const clients = yield* ClientMap
      const platformKey = yield* PlatformKey
      const digest = yield* Digest.Digest

      /** The model behind a key, and its name. */
      const modelFor = (key: Redacted.Redacted<string>) =>
        Effect.map(keyRef(key), (ref) => ({ model: clients.get(ref), name: ref.model })).pipe(
          Effect.provideService(Digest.Digest, digest)
        )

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
        if (Option.isNone(platformKey))
          return yield* Effect.die(new Error("The hosted agent has no platform key here."))
        const { model, name } = yield* modelFor(platformKey.value)
        return {
          payer,
          model,
          // With no key of their own there is none to refuse.
          charge: (next: AgentUse) =>
            governance
              .authorize(learnerId, noByoKey, next)
              .pipe(Effect.catchTag("ByoKeyRejected", Effect.die), Effect.asVoid),
          record: (source: SpendSource, tokens: TokenCounts) =>
            Effect.asSome(governance.record({ learnerId, payer, source, model: name, tokens })),
          refine: <E>(error: E) => error
        } satisfies ModelGrant
      })

      return ModelAccess.of({ grant })
    })
  )
}
