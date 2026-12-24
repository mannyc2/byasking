import { Context, type Effect, type Option, Redacted, Schema } from "effect"

/**
 * What anyone may learn about the learner's stored model key: whether there is one, its last four characters and when
 * it was saved. Never the key.
 */
export const KeyStatus = Schema.Struct({
  configured: Schema.Boolean,
  lastFour: Schema.NullOr(Schema.String),
  updatedAt: Schema.NullOr(Schema.DateTimeUtc)
})
export type KeyStatus = typeof KeyStatus.Type

export const noKey: KeyStatus = { configured: false, lastFour: null, updatedAt: null }

/** Anthropic's API keys: `sk-ant-`, then letters, digits, `-` and `_`. */
const ANTHROPIC_KEY = /^sk-ant-[A-Za-z0-9_-]{20,250}$/

/** Whether a pasted key has the shape of an Anthropic API key. Says nothing about the key itself, ever. */
export const isAnthropicKey = (key: Redacted.Redacted<string>): boolean => ANTHROPIC_KEY.test(Redacted.value(key))

/**
 * The learner's own model key, kept encrypted where their data is. Only the hosted agent's model client reads the key;
 * everything a page or an agent can see comes from `keyStatus`, which holds no more of it than its last four.
 */
export class KeyVault extends Context.Service<
  KeyVault,
  {
    /** Stores the key, replacing any before it. */
    readonly putAnthropicKey: (key: Redacted.Redacted<string>) => Effect.Effect<KeyStatus>
    readonly getAnthropicKey: Effect.Effect<Option.Option<Redacted.Redacted<string>>>
    readonly keyStatus: Effect.Effect<KeyStatus>
    /** Whether there was a key to delete. */
    readonly deleteAnthropicKey: Effect.Effect<boolean>
  }
>()("@tutor/core/ports/KeyVault") {}
