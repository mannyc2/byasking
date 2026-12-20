/**
 * Who the app is signed in as. The bearer token is all there is of it: an
 * `stp_` personal token, or the token a device-code or magic-link sign-in
 * hands over. It lives in the Keychain and in memory while the app runs.
 */
import { Context, Effect, Layer, Option, Queue, Schema, Stream, SubscriptionRef } from "effect"
import { Query, UiSchema } from "effect/ui"
import { SecureStore, type StoreFailed } from "./storage.ts"

/** Something the API takes after `Bearer `: no spaces, and long enough to be a token. */
export const looksLikeBearer = (token: string): boolean => /^[A-Za-z0-9._~+/=-]{16,512}$/.test(token)

/** What was offered isn't a token the API could take. */
export class NotAToken extends Schema.TaggedError<NotAToken, { readonly brand: unique symbol }>()("NotAToken", {}) {}

const BEARER_KEY = "bearer"

/** The bearer token, kept in the Keychain between launches. */
export class TokenVault extends Context.Service<
  TokenVault,
  {
    readonly read: Effect.Effect<Option.Option<string>, StoreFailed>
    readonly write: (token: string) => Effect.Effect<void, StoreFailed>
    readonly clear: Effect.Effect<void, StoreFailed>
  }
>()("@tutor/ios/services/auth/TokenVault") {
  /** On a `SecureStore`: the Keychain in the app, memory in tests. */
  static readonly layer = Layer.effect(
    TokenVault,
    Effect.map(SecureStore, (store) => ({
      read: Effect.map(store.get(BEARER_KEY), Option.filter(looksLikeBearer)),
      write: (token: string) => store.set(BEARER_KEY, token),
      clear: store.remove(BEARER_KEY)
    }))
  )

  /** In memory, starting with `token`, for tests. */
  static readonly layerMemory = (token?: string) =>
    TokenVault.layer.pipe(Layer.provide(SecureStore.layerMemory(token === undefined ? {} : { [BEARER_KEY]: token })))
}

/** Signed in or not. `expired` is a sign-in the API stopped taking, so the app says so before asking again. */
export const AuthState = UiSchema.TaggedEnum({
  SignedIn: {},
  SignedOut: { expired: Schema.Boolean }
})
export type AuthState = typeof AuthState.Type

/** The sign-in, as the app holds it while it runs. */
export class Auth extends Context.Service<
  Auth,
  {
    /** The token to send, if signed in. */
    readonly bearer: Effect.Effect<Option.Option<string>>
    readonly state: Effect.Effect<AuthState>
    /** The state now, then each change. */
    readonly changes: Stream.Stream<AuthState>
    /** Keeps a token the learner or a sign-in gave, and signs in with it. */
    readonly signIn: (token: string) => Effect.Effect<void, NotAToken | StoreFailed>
    /** The API answered 401: the token is forgotten and the learner asked to sign in again. */
    readonly expire: Effect.Effect<void>
    readonly signOut: Effect.Effect<void>
  }
>()("@tutor/ios/services/auth") {
  /** Starts from what the Keychain holds. A Keychain that fails to answer starts signed out. */
  static readonly layer = Layer.effect(
    Auth,
    Effect.gen(function* () {
      const vault = yield* TokenVault
      const saved = yield* Effect.orElseSucceed(vault.read, () => Option.none<string>())
      const token = yield* SubscriptionRef.make(saved)
      const expired = yield* SubscriptionRef.make(false)
      const stateOf = (held: Option.Option<string>, gone: boolean): AuthState =>
        Option.isSome(held) ? AuthState.SignedIn() : AuthState.SignedOut({ expired: gone })
      const state = Effect.zipWith(SubscriptionRef.get(token), SubscriptionRef.get(expired), stateOf)
      const forget = (gone: boolean) =>
        Effect.andThen(SubscriptionRef.set(expired, gone), SubscriptionRef.set(token, Option.none())).pipe(
          Effect.andThen(Effect.ignore(vault.clear))
        )
      return {
        bearer: SubscriptionRef.get(token),
        state,
        changes: Stream.concat(
          Stream.fromEffect(state),
          Stream.mapEffect(SubscriptionRef.changes(token), () => state)
        ).pipe(Stream.changesWith((a, b) => a._tag === b._tag)),
        signIn: Effect.fn("Auth.signIn")(function* (offered: string) {
          const trimmed = offered.trim()
          if (!looksLikeBearer(trimmed)) return yield* new NotAToken()
          yield* vault.write(trimmed)
          yield* SubscriptionRef.set(expired, false)
          yield* SubscriptionRef.set(token, Option.some(trimmed))
        }),
        expire: Effect.flatMap(SubscriptionRef.get(token), (held) =>
          Option.isSome(held) ? forget(true) : Effect.void
        ),
        signOut: forget(false)
      }
    })
  )

  /** Signed in with `token`, or out, for tests. */
  static readonly layerMemory = (token?: string) => Auth.layer.pipe(Layer.provide(TokenVault.layerMemory(token)))
}

/**
 * Whether the API answers. The HTTP client and the live socket report it, the
 * query cache refetches when it comes back, and the app shows a banner while
 * it's gone.
 */
export class Network extends Context.Service<Network, Query.SettableSignal>()("@tutor/ios/services/auth/Network") {
  static readonly layer = Layer.sync(Network, () => Query.makeSignal(true))
  /** The query cache's connectivity is the network's. */
  static readonly layerConnectivity = Layer.effect(Query.Connectivity, Network)
}

/** Each change of the network, as it happens. */
export const networkChanges = (network: Query.SettableSignal): Stream.Stream<boolean> =>
  Stream.callback<boolean>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => network.subscribe((online) => void Queue.offerUnsafe(queue, online))),
      (off) => Effect.sync(off)
    )
  )
