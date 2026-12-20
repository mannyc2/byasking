import { Context, Effect, Layer, Option, Redacted } from "effect"
import { Digest } from "effect/crypto"
import { AiError, type LanguageModel, type Model } from "effect/ai"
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
  /** Counts what a call spent, against the plan's budget when it was our key. */
  readonly recordUsage: (tokens: number) => Effect.Effect<void>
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

/**
 * Grants a model for a hosted call. A learner with their own key always gets that key, and only that key: if it is
 * malformed or the provider refuses it, the call fails with `ByoKeyRejected` and never moves to ours. Only a learner
 * with no key of their own reaches our key, and only through `EntitlementGate`.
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
  static readonly layer = Layer.effect(
    ModelAccess,
    Effect.gen(function* () {
      const clients = yield* ClientMap
      const gate = yield* EntitlementGate
      const platformKey = yield* PlatformKey
      const digest = yield* Digest.Digest

      const modelFor = (key: Redacted.Redacted<string>) =>
        Effect.map(keyRef(key), (ref) => clients.get(ref)).pipe(Effect.provideService(Digest.Digest, digest))

      const grant = Effect.fn("ModelAccess.grant")(function* (
        learnerId: LearnerId,
        byoKey: Option.Option<Redacted.Redacted<string>>,
        use: AgentUse
      ) {
        if (Option.isSome(byoKey)) {
          if (!KEY_SHAPE.test(Redacted.value(byoKey.value))) return yield* new ByoKeyRejected({ problem: "malformed" })
          const model = yield* modelFor(byoKey.value)
          return {
            payer: "byo",
            model,
            charge: () => Effect.void,
            recordUsage: () => Effect.void,
            refine: refineByo
          } satisfies ModelGrant
        }
        yield* gate.checkBudget(learnerId, use)
        if (Option.isNone(platformKey))
          return yield* Effect.die(new Error("The hosted agent has no platform key here."))
        const model = yield* modelFor(platformKey.value)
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
}
