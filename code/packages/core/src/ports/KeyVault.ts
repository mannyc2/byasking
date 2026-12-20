import { Context, DateTime, Effect, Layer, Option, Redacted, Ref, Schema } from "effect"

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

/** The part of a secret the settings page may show. */
export const lastFourOf = (secret: Redacted.Redacted<string>): string => Redacted.value(secret).slice(-4)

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
>()("@tutor/core/ports/KeyVault") {
  /** A vault in memory, for tests and local tools. It keeps the same promises: `keyStatus` never shows the key. */
  static readonly inMemory = Layer.effect(
    KeyVault,
    Effect.gen(function* () {
      const stored = yield* Ref.make(
        Option.none<{ readonly key: Redacted.Redacted<string>; readonly updatedAt: DateTime.Utc }>()
      )
      const keyStatus = Effect.map(
        Ref.get(stored),
        Option.match({
          onNone: () => noKey,
          onSome: ({ key, updatedAt }): KeyStatus => ({ configured: true, lastFour: lastFourOf(key), updatedAt })
        })
      )
      return KeyVault.of({
        putAnthropicKey: (key) =>
          DateTime.now.pipe(
            Effect.flatMap((updatedAt) => Ref.set(stored, Option.some({ key, updatedAt }))),
            Effect.andThen(keyStatus)
          ),
        getAnthropicKey: Effect.map(
          Ref.get(stored),
          Option.map(({ key }) => key)
        ),
        keyStatus,
        deleteAnthropicKey: Ref.modify(stored, (was) => [Option.isSome(was), Option.none()])
      })
    })
  )
}
