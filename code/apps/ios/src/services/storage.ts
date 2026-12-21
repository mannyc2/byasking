/**
 * Where the app keeps things between launches. Secrets go in the Keychain;
 * the rest (the look, reader marks, writes waiting for the network) in
 * `Preferences`. Both are ports: the entry module adapts the Keychain's
 * native module, and tests keep everything in memory.
 */
import { Context, Effect, Layer, Option, Ref, Schema } from "effect"

/** The Keychain didn't answer. What was asked of it is in `method`. */
export class StoreFailed extends Schema.TaggedError<StoreFailed, { readonly brand: unique symbol }>()("StoreFailed", {
  method: Schema.String
}) {}

/** The Keychain's calls, as `expo-secure-store`'s native module has them. */
export interface KeychainModule {
  readonly getValueWithKeyAsync: (key: string, options: KeychainOptions) => Promise<string | null>
  readonly setValueWithKeyAsync: (value: string, key: string, options: KeychainOptions) => Promise<void>
  readonly deleteValueWithKeyAsync: (key: string, options: KeychainOptions) => Promise<void>
}

/** Kept on this device only, readable once it was first unlocked, so a refresh in the background still signs in. */
export interface KeychainOptions {
  readonly keychainService: string
  readonly keychainAccessible: number
}

/** `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`, as expo-secure-store numbers it. */
const AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY = 1

/** A property of something a native module handed over, or nothing. */
export const field = (value: unknown, key: string): unknown =>
  typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined

const isKeychain = (value: unknown): value is KeychainModule =>
  typeof field(value, "getValueWithKeyAsync") === "function" &&
  typeof field(value, "setValueWithKeyAsync") === "function" &&
  typeof field(value, "deleteValueWithKeyAsync") === "function"

/** expo-secure-store's module, where Expo's runtime puts it, when the build links it. */
export const findKeychain = (global: object): KeychainModule | undefined => {
  const found = field(field(field(global, "expo"), "modules"), "ExpoSecureStore")
  return isKeychain(found) ? found : undefined
}

/** A few secrets, by name. */
export class SecureStore extends Context.Service<
  SecureStore,
  {
    readonly get: (key: string) => Effect.Effect<Option.Option<string>, StoreFailed>
    readonly set: (key: string, value: string) => Effect.Effect<void, StoreFailed>
    readonly remove: (key: string) => Effect.Effect<void, StoreFailed>
  }
>()("@tutor/ios/services/storage/SecureStore") {
  /** In memory, for tests and for a build without the Keychain module. */
  static readonly layerMemory = (initial: Record<string, string> = {}) =>
    Layer.effect(
      SecureStore,
      Effect.map(Ref.make<Record<string, string>>(initial), (saved) => ({
        get: (key: string) => Effect.map(Ref.get(saved), (all) => Option.fromUndefinedOr(all[key])),
        set: (key: string, value: string) => Ref.update(saved, (all) => ({ ...all, [key]: value })),
        remove: (key: string) =>
          Ref.update(saved, (all) => Object.fromEntries(Object.entries(all).filter(([name]) => name !== key)))
      }))
    )

  /** The iOS Keychain, through expo-secure-store's native module. */
  static readonly layerKeychain = (keychain: KeychainModule, service = "com.byasking.tutor") => {
    const options: KeychainOptions = {
      keychainService: service,
      keychainAccessible: AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY
    }
    const call = <A>(method: string, f: () => Promise<A>) =>
      Effect.tryPromise({ try: f, catch: () => new StoreFailed({ method }) })
    return Layer.succeed(SecureStore, {
      get: (key) =>
        Effect.map(
          call("get", () => keychain.getValueWithKeyAsync(key, options)),
          Option.fromNullishOr
        ),
      set: (key, value) => call("set", () => keychain.setValueWithKeyAsync(value, key, options)),
      remove: (key) => call("remove", () => keychain.deleteValueWithKeyAsync(key, options))
    })
  }
}

/** Preferences on a secret store, whose failures read as nothing kept. */
const preferencesOver = (store: SecureStore["Service"]) => ({
  get: (key: string) => Effect.orElseSucceed(store.get(key), () => Option.none<string>()),
  set: (key: string, value: string) => Effect.ignore(store.set(key, value)),
  remove: (key: string) => Effect.ignore(store.remove(key))
})

/**
 * The app's preferences: the look, the reader's marks, writes held for the
 * network. Small strings by key. Losing one costs the learner a preference,
 * no more, so a store that fails reads as empty.
 */
export class Preferences extends Context.Service<
  Preferences,
  {
    readonly get: (key: string) => Effect.Effect<Option.Option<string>>
    readonly set: (key: string, value: string) => Effect.Effect<void>
    readonly remove: (key: string) => Effect.Effect<void>
  }
>()("@tutor/ios/services/storage/Preferences") {
  /** In memory, for tests and for a build without the Keychain module. */
  static readonly layerMemory = (initial: Record<string, string> = {}) =>
    Layer.effect(Preferences, Effect.map(SecureStore, preferencesOver)).pipe(
      Layer.provide(SecureStore.layerMemory(initial))
    )

  /** In the Keychain, under a service of their own, so nothing else needs a native module. */
  static readonly layerKeychain = (keychain: KeychainModule) =>
    Layer.effect(Preferences, Effect.map(SecureStore, preferencesOver)).pipe(
      Layer.provide(SecureStore.layerKeychain(keychain, "com.byasking.tutor.preferences"))
    )
}

/** A value kept as JSON under `key`, or `fallback` when there's none or it no longer decodes. */
export const readSaved = <A, I>(schema: Schema.Codec<A, I>, key: string, fallback: A) =>
  Effect.gen(function* () {
    const saved = yield* Effect.flatMap(Preferences, (preferences) => preferences.get(key))
    if (Option.isNone(saved)) return fallback
    return yield* Schema.decodeEffect(Schema.fromJsonString(schema))(saved.value).pipe(
      Effect.orElseSucceed(() => fallback)
    )
  })

/** Keeps `value` as JSON under `key`. */
export const writeSaved = <A, I>(schema: Schema.Codec<A, I>, key: string, value: A) =>
  Effect.gen(function* () {
    const preferences = yield* Preferences
    const raw = yield* Schema.encodeEffect(Schema.fromJsonString(schema))(value)
    yield* preferences.set(key, raw)
  }).pipe(Effect.ignore)
