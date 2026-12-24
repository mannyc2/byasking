import { AnthropicClient, AnthropicLanguageModel } from "@effect/ai-anthropic"
import { Config, Context, Effect, Equal, Hash, Layer, LayerMap, Option, Redacted, Stream } from "effect"
import { Digest } from "effect/crypto"

/** What the hosted agent runs on. The model is a setting: the cheapest current Claude model that tutors well. */
export interface AgentSettingsShape {
  readonly model: string
  /** The most a single model reply may write. */
  readonly maxTokens: number
  /** How many model rounds one turn may take, tool calls included, before it has to answer. */
  readonly maxSteps: number
  /** Whether each turn ends with a beat our model draws for the stage. */
  readonly beats: boolean
}

export const defaultAgentSettings: AgentSettingsShape = {
  model: "claude-haiku-5-5",
  // A diagram or a beat is written out whole in one call, so a reply needs room for one.
  maxTokens: 4096,
  // Enough to look for a saved beat, check a drawing, show it, grade the answer and reply.
  maxSteps: 8,
  beats: true
}

/** The settings in force. A Reference, so nothing has to provide it; `AGENT_MODEL` changes the model. */
export const AgentSettings = Context.Reference<AgentSettingsShape>("@tutor/agent/clientMap/AgentSettings", {
  defaultValue: () => defaultAgentSettings
})

/** The settings from the environment, over the defaults. */
export const agentSettingsFromConfig = Layer.effect(
  AgentSettings,
  Effect.map(Config.option(Config.String("AGENT_MODEL")), (model): AgentSettingsShape => ({
    ...defaultAgentSettings,
    model: Option.getOrElse(model, () => defaultAgentSettings.model)
  }))
)

/**
 * A key with the model it runs, as the client map holds it: told apart by the key's SHA-256 alone, so the key itself is
 * never a map key, a log field or a span attribute. It prints as its digest's first characters, never the key.
 */
export class KeyRef implements Equal.Equal {
  readonly digest: string
  readonly model: string
  readonly maxTokens: number
  readonly key: Redacted.Redacted<string>
  constructor(
    digest: string,
    settings: Pick<AgentSettingsShape, "model" | "maxTokens">,
    key: Redacted.Redacted<string>
  ) {
    this.digest = digest
    this.model = settings.model
    this.maxTokens = settings.maxTokens
    this.key = key
  }
  [Equal.symbol](that: Equal.Equal): boolean {
    return (
      that instanceof KeyRef &&
      that.digest === this.digest &&
      that.model === this.model &&
      that.maxTokens === this.maxTokens
    )
  }
  [Hash.symbol](): number {
    return Hash.string(`${this.digest}:${this.model}:${this.maxTokens}`)
  }
  toJSON() {
    return { key: `sha256:${this.digest.slice(0, 12)}`, model: this.model }
  }
  toString() {
    return `KeyRef(sha256:${this.digest.slice(0, 12)}, ${this.model})`
  }
}

const utf8 = new TextEncoder()

/** The key's reference for the model in force. Only its digest is ever compared or shown. */
export const keyRef = Effect.fn("ClientMap.keyRef")(function* (key: Redacted.Redacted<string>) {
  const digest = yield* Digest.Digest.use((d) => d.digestHex(Digest.sha256, utf8.encode(Redacted.value(key))))
  return new KeyRef(digest, yield* AgentSettings, key)
})

/**
 * One Anthropic client and language model per key, built on first use and dropped after ten idle minutes. A learner's
 * own key and our platform key each get their own entry; nothing here ever puts one key in place of another.
 */
export class ClientMap extends LayerMap.Service<ClientMap>()("@tutor/agent/clientMap/ClientMap", {
  lookup: (ref: KeyRef) =>
    AnthropicLanguageModel.model(ref.model, { max_tokens: ref.maxTokens }).pipe(
      Layer.provide(AnthropicClient.layer({ apiKey: ref.key }))
    ),
  idleTimeToLive: "10 minutes"
}) {}

/**
 * Marks the end of what the next call sends again. Reading it back costs a tenth of sending it, and writing it a
 * quarter more, so only calls that come in a row are marked. It lasts five minutes from its last use.
 */
export const CACHE_MARK = { type: "ephemeral" } as const

/** Caches a talk up to its newest message, which moves along with each round. */
export const cachingTalk = Stream.provideService(AnthropicLanguageModel.Config, { cache_control: CACHE_MARK })

/** Our own key, for learners whose paid plan covers the hosted agent. None when the stage has no key. */
export class PlatformKey extends Context.Service<PlatformKey, Option.Option<Redacted.Redacted<string>>>()(
  "@tutor/agent/clientMap/PlatformKey"
) {
  static readonly layerConfig = Layer.effect(PlatformKey, Config.option(Config.Redacted("ANTHROPIC_API_KEY")))
}
