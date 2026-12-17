// First-party hosted agent. Reuses the same TutorTools in-process, so the agent
// and external MCP clients can never drift apart.
import { AnthropicClient, AnthropicLanguageModel } from "@effect/ai-anthropic"
import { Config, Context, Effect, Layer, LayerMap, Redacted, Schema } from "effect"
import { AiError, Chat, Prompt } from "effect/ai"
import { FetchHttpClient } from "effect/http"
import { RateLimiter } from "effect/persistence"
import type { LearnerId } from "./domain.ts"
import { CurrentLearner, TutorTools } from "./tools.ts"

// Where encrypted BYO keys live (decrypted with effect/crypto Aead; sketch).
export class KeyVault extends Context.Service<KeyVault, {
  anthropicKey(learnerId: LearnerId): Effect.Effect<Redacted.Redacted<string> | undefined>
}>()("tutor/KeyVault") {}

// One AnthropicClient per learner with a BYO key, dropped after 10 idle minutes.
// Learners without a key share the house key from config.
export class ClientMap extends LayerMap.Service<ClientMap>()("tutor/ClientMap", {
  lookup: (learnerId: LearnerId) => Layer.unwrap(Effect.gen(function*() {
    const own = yield* (yield* KeyVault).anthropicKey(learnerId)
    const apiKey = own ?? (yield* Config.Redacted("ANTHROPIC_API_KEY"))
    return AnthropicClient.layer({ apiKey })
  })).pipe(Layer.provide(FetchHttpClient.layer)),
  idleTimeToLive: "10 minutes"
}) {}

export class AgentError extends Schema.TaggedError<AgentError>()("AgentError", {
  reason: Schema.Union([AiError.AiErrorReason, Schema.Literal("RateLimited")])
}) {}

export class TutorAgent extends Context.Service<TutorAgent, {
  turn(learnerId: LearnerId, history: string | undefined, message: string): Effect.Effect<{ text: string; history: string }, AgentError>
}>()("tutor/TutorAgent") {
  static readonly layer = Layer.effect(TutorAgent, Effect.gen(function*() {
    const tools = yield* TutorTools
    const limiter = yield* RateLimiter.RateLimiter
    const clients = yield* ClientMap
    // Model id from config, never hard-coded in the call sites.
    const modelId = yield* Config.String("TUTOR_MODEL").pipe(Config.withDefault("claude-sonnet-5-5"))
    const model = AnthropicLanguageModel.model(modelId)

    const turn = Effect.fn("TutorAgent.turn")(function*(learnerId: LearnerId, history: string | undefined, message: string) {
      // Free tier: 50 turns per day per learner (BYO-key learners could skip this).
      yield* limiter.consume({ key: `agent:${learnerId}`, limit: 50, window: "1 day", onExceeded: "fail" }).pipe(
        Effect.mapError(() => new AgentError({ reason: "RateLimited" }))
      )
      const chat = history === undefined
        ? yield* Chat.fromPrompt(Prompt.empty.pipe(Prompt.setSystem("You are a Socratic tutor. Ask, don't tell.")))
        : yield* Chat.fromJson(history)
      let response = yield* chat.generateText({ prompt: message, toolkit: tools })
      // Let the model call tools until it produces a final answer (bounded).
      for (let i = 0; i < 8 && response.toolCalls.length > 0; i++) {
        response = yield* chat.generateText({ prompt: [], toolkit: tools })
      }
      return { text: response.text, history: yield* chat.exportJson }
    }, (eff, learnerId) => eff.pipe(
      Effect.provide(model),
      Effect.provide(ClientMap.get(learnerId)),
      Effect.provideService(ClientMap, clients),
      Effect.catchTag("AiError", (e) => Effect.fail(new AgentError({ reason: e.reason }))),
      // Missing house key or a corrupt stored history are bugs, not user errors.
      Effect.catchTags({ ConfigError: Effect.die, SchemaError: Effect.die })
    ))
    return TutorAgent.of({ turn: (id, h, m) => turn(id, h, m).pipe(Effect.provideService(CurrentLearner, { id, scopes: new Set(["tutor.read", "tutor.write"] as const) })) })
  }))
}
