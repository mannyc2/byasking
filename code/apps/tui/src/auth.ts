/**
 * Signing in. A token comes from the environment, from `byasking login
 * --token`, or from a code the learner approves in a browser (RFC 8628).
 * Tokens are `Redacted` all the way, and each is kept for its own server, so
 * one is never sent to another address.
 */
import { Context, Duration, Effect, Layer, Option, Redacted, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { KeptFiles, keptJson, Server, tokenFromEnvironment } from "./config.ts"

const AUTH_FILE = "auth.json"

/** A token for each server the learner has signed in to. */
const Saved = Schema.Struct({ servers: Schema.Record(Schema.String, Schema.Struct({ token: Schema.String })) })
const authFile = keptJson(AUTH_FILE, Saved, { servers: {} })

export type Token = Redacted.Redacted<string>

/** Keeps the token for the server in use. */
export class CredentialStore extends Context.Service<
  CredentialStore,
  {
    readonly get: Effect.Effect<Option.Option<Token>>
    readonly set: (token: Token) => Effect.Effect<void, SignInFailed>
    readonly clear: Effect.Effect<void, SignInFailed>
    /** Where it's kept, to tell the learner. */
    readonly place: string
  }
>()("@tutor/tui/auth/CredentialStore") {
  static readonly layer = Layer.effect(
    CredentialStore,
    Effect.gen(function* () {
      const files = yield* KeptFiles
      const { origin } = yield* Server
      const save = (change: (servers: typeof Saved.Type.servers) => typeof Saved.Type.servers) =>
        Effect.flatMap(authFile.read, ({ servers }) => authFile.write({ servers: change(servers) })).pipe(
          Effect.provideService(KeptFiles, files),
          Effect.mapError(({ message }) => new SignInFailed({ reason: "not_kept", message }))
        )
      return {
        get: authFile.read.pipe(
          Effect.map(({ servers }) => Option.fromUndefinedOr(servers[origin])),
          Effect.map(Option.map(({ token }) => Redacted.make(token))),
          Effect.provideService(KeptFiles, files)
        ),
        set: (token) => save((servers) => ({ ...servers, [origin]: { token: Redacted.value(token) } })),
        clear: save(({ [origin]: _gone, ...others }) => others),
        place: files.pathOf(AUTH_FILE)
      }
    })
  )
}

/** `refused` is the server saying no; `unreachable` is no answer at all. */
export class SignInFailed extends Schema.TaggedError<SignInFailed, { readonly brand: unique symbol }>()(
  "SignInFailed",
  {
    reason: Schema.Literals(["expired", "refused", "unreachable", "bad_token", "not_kept", "from_environment"]),
    message: Schema.String
  }
) {}

/** RFC 8628's answer to a device that asks to sign in. */
export const DeviceCode = Schema.Struct({
  device_code: Schema.Redacted(Schema.String),
  user_code: Schema.String,
  verification_uri: Schema.String,
  verification_uri_complete: Schema.optional(Schema.String),
  expires_in: Schema.Int,
  interval: Schema.optional(Schema.Int)
})
export type DeviceCode = typeof DeviceCode.Type

const DeviceCodeWire = Schema.Struct({
  ...DeviceCode.fields,
  device_code: Schema.RedactedFromValue(Schema.String)
})
const Granted = Schema.Struct({ access_token: Schema.RedactedFromValue(Schema.String) })
const Refused = Schema.Struct({ error: Schema.String, interval: Schema.optional(Schema.Int) })

const DEVICE_CODE_PATH = "/oauth/device/code"
const DEVICE_TOKEN_PATH = "/oauth/device/token"
const GRANT_TYPE = "urn:ietf:params:oauth:grant-type:device_code"
/** What RFC 8628 asks for when the server names no interval, and what each `slow_down` adds. */
const INTERVAL = 5
const SLOWER = 5

const expired = new SignInFailed({ reason: "expired", message: "The code expired before it was approved." })
const unreachable = new SignInFailed({ reason: "unreachable", message: "The tutor didn't answer. Try again." })
const refused = new SignInFailed({ reason: "refused", message: "The tutor didn't approve this device." })

type Poll = { readonly _tag: "Granted"; readonly token: Token } | { readonly _tag: "Wait"; readonly seconds: number }

/** A personal token as the tutor mints one. */
const isPersonalToken = (token: string) => /^stp_[A-Za-z0-9_-]{16,}$/.test(token)

export class Auth extends Context.Service<
  Auth,
  {
    /** The token to call with: the environment's, or the saved one. */
    readonly token: Effect.Effect<Option.Option<Token>>
    /** Where the token in use comes from. */
    readonly source: Effect.Effect<"environment" | "saved" | "none">
    readonly requestCode: Effect.Effect<DeviceCode, SignInFailed>
    /** Waits for the code to be approved, asking no more often than the server allows, then keeps the token. */
    readonly waitForApproval: (code: DeviceCode) => Effect.Effect<void, SignInFailed>
    readonly useToken: (token: string) => Effect.Effect<void, SignInFailed>
    readonly signOut: Effect.Effect<void, SignInFailed>
  }
>()("@tutor/tui/auth") {
  static readonly layer = Layer.effect(
    Auth,
    Effect.gen(function* () {
      const store = yield* CredentialStore
      const { origin } = yield* Server
      const http = (yield* HttpClient.HttpClient).pipe(
        HttpClient.mapRequestInput(HttpClientRequest.prependUrl(origin)),
        HttpClient.mapRequestInput(HttpClientRequest.acceptJson)
      )
      const environment = yield* tokenFromEnvironment

      const post = (path: string, form: Record<string, string>) =>
        http
          .execute(HttpClientRequest.post(path).pipe(HttpClientRequest.bodyUrlParams(form)))
          .pipe(Effect.mapError(() => unreachable))

      const requestCode = post(DEVICE_CODE_PATH, { client_id: "byasking", scope: "tutor:read tutor:write" }).pipe(
        Effect.flatMap((response) =>
          response.status === 200
            ? Effect.mapError(HttpClientResponse.schemaBodyJson(DeviceCodeWire)(response), () => unreachable)
            : Effect.fail(response.status === 400 || response.status === 429 ? tooMany : unreachable)
        )
      )

      const poll = Effect.fn("Auth.poll")(function* ({ device_code }: DeviceCode, seconds: number) {
        const response = yield* post(DEVICE_TOKEN_PATH, {
          grant_type: GRANT_TYPE,
          client_id: "byasking",
          device_code: Redacted.value(device_code)
        })
        if (response.status === 200) {
          const { access_token } = yield* Effect.mapError(
            HttpClientResponse.schemaBodyJson(Granted)(response),
            () => unreachable
          )
          return { _tag: "Granted", token: access_token } satisfies Poll
        }
        const { error, interval } = yield* Effect.mapError(
          HttpClientResponse.schemaBodyJson(Refused)(response),
          () => unreachable
        )
        switch (error) {
          case "authorization_pending":
            return { _tag: "Wait", seconds } satisfies Poll
          case "slow_down":
            return { _tag: "Wait", seconds: Math.max(interval ?? 0, seconds + SLOWER) } satisfies Poll
          case "expired_token":
            return yield* expired
          default:
            return yield* refused
        }
      })

      const approval = (code: DeviceCode, seconds: number): Effect.Effect<Token, SignInFailed> =>
        Effect.sleep(Duration.seconds(seconds)).pipe(
          // One answer that didn't come isn't a no. The next try waits longer, as RFC 8628 asks.
          Effect.andThen(
            Effect.catchIf(
              poll(code, seconds),
              ({ reason }) => reason === "unreachable",
              () => Effect.succeed<Poll>({ _tag: "Wait", seconds: seconds + SLOWER })
            )
          ),
          Effect.flatMap((answer) =>
            answer._tag === "Granted"
              ? Effect.succeed(answer.token)
              : Effect.suspend(() => approval(code, answer.seconds))
          )
        )

      return {
        token: Option.isSome(environment) ? Effect.succeed(environment) : store.get,
        source: Option.isSome(environment)
          ? Effect.succeed("environment")
          : Effect.map(store.get, (saved) => (Option.isSome(saved) ? "saved" : "none")),
        requestCode,
        waitForApproval: (code) =>
          approval(code, code.interval ?? INTERVAL).pipe(
            Effect.timeoutOrElse({ duration: Duration.seconds(code.expires_in), orElse: () => Effect.fail(expired) }),
            Effect.flatMap(store.set)
          ),
        useToken: (typed) =>
          isPersonalToken(typed.trim()) ? store.set(Redacted.make(typed.trim())) : Effect.fail(badToken),
        signOut: Option.isSome(environment) ? Effect.fail(setOutside) : store.clear
      }
    })
  )
}

const tooMany = new SignInFailed({ reason: "refused", message: "Too many sign-ins just now. Wait a minute." })
const badToken = new SignInFailed({
  reason: "bad_token",
  message: "That isn't a personal token. Tokens start with stp_, and you can make one in Settings."
})
const setOutside = new SignInFailed({
  reason: "from_environment",
  message: "The token comes from TUTOR_TOKEN. Unset it to sign out."
})
