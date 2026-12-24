/**
 * The ways in. A link mailed to the learner opens the app with a code
 * (`byasking://auth/callback?code=…`), good only with the request this phone
 * kept when it asked for the mail; a device code is approved on the site
 * from any signed-in browser (RFC 8628); and a personal token from Settings
 * can be pasted. Each ends with a token in the vault.
 */
import { TutorApi } from "@tutor/core/api"
import { ApiClient, ApiFailed, asApiFailed } from "@tutor/core/client"
import { EMAIL_LINK_PATH, EMAIL_TOKEN_PATH } from "@tutor/core/emailLink"
import { Effect, Option, Schema } from "effect"
import { HttpClient, HttpClientError, HttpClientRequest, HttpClientResponse } from "effect/http"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import { Command } from "effect/ui"
import { isOffline } from "./api.ts"
import { Auth, looksLikeBearer } from "./auth.ts"
import { SecureStore } from "./storage.ts"

export const DEVICE_CODE_PATH = "/oauth/device/code"
export const DEVICE_TOKEN_PATH = "/oauth/device/token"
export const DEVICE_GRANT_TYPE = "urn:ietf:params:oauth:grant-type:device_code"
/**
 * What the phone asks to be let in for: to read and record, as any app does, and to manage the account from Settings.
 * The learner reads it on the page where they type the code.
 */
export const PHONE_SCOPES = "tutor:read tutor:write tutor:manage"
/** Who's asking, which RFC 8628 has every device say. */
const CLIENT_ID = "byasking"

/** The API as `token` signs in to it, whoever the app itself is signed in as. */
export const clientAs = (token: string) =>
  HttpApiClient.make(TutorApi, { transformClient: HttpClient.mapRequest(HttpClientRequest.bearerToken(token)) })

/** How asking for a link went. */
export const LinkOutcome = Schema.Union([
  Schema.TaggedStruct("Sent", {}),
  Schema.TaggedStruct("Limited", {}),
  Schema.TaggedStruct("Failed", { message: Schema.String })
])
export type LinkOutcome = typeof LinkOutcome.Type

const linkProblem = (status: number): LinkOutcome =>
  status === 429
    ? { _tag: "Limited" }
    : {
        _tag: "Failed",
        message:
          status === 0
            ? "The tutor can't be reached. Check your connection and try again."
            : status === 400
              ? "That doesn't look like an email address."
              : "The link couldn't be sent. Try again in a minute."
      }

/** Where the Keychain has the request a mailed link answers. A new mail takes its place. */
const REQUEST_KEY = "email-link"
const LinkSent = Schema.Struct({ request: Schema.String })

/** Asks the API to mail a sign-in link, and keeps the request it answers with: the link's code is no use without it. */
export class RequestLink extends Command.Service<RequestLink>()("tutor/ios/RequestLink", {
  args: { email: Schema.String, returnTo: Schema.optional(Schema.String) },
  success: LinkOutcome,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const http = yield* HttpClient.HttpClient
      const store = yield* SecureStore
      return ({ email, returnTo }: { readonly email: string; readonly returnTo?: string | undefined }) =>
        HttpClientRequest.post(EMAIL_LINK_PATH).pipe(
          HttpClientRequest.bodyUrlParams({
            client_id: CLIENT_ID,
            scope: PHONE_SCOPES,
            email: email.trim(),
            return_to: returnTo ?? "/"
          }),
          HttpClient.filterStatusOk(http).execute,
          Effect.flatMap(HttpClientResponse.schemaBodyJson(LinkSent)),
          asApiFailed,
          Effect.matchEffect({
            onSuccess: ({ request }) =>
              store.set(REQUEST_KEY, request).pipe(
                Effect.as<LinkOutcome>({ _tag: "Sent" }),
                Effect.orElseSucceed((): LinkOutcome => ({
                  _tag: "Failed",
                  message: "This phone couldn't keep the sign-in. Try again."
                }))
              ),
            onFailure: ({ status }) => Effect.succeed(linkProblem(status))
          })
        )
    })
  )
}

/** What the device shows while it waits: the code to type, where, and how often to ask. */
export const DeviceGrant = Schema.Struct({
  device_code: Schema.String,
  user_code: Schema.String,
  verification_uri: Schema.String,
  verification_uri_complete: Schema.optional(Schema.String),
  expires_in: Schema.Finite,
  interval: Schema.Finite
})
export type DeviceGrant = typeof DeviceGrant.Type

export class StartDeviceCode extends Command.Service<StartDeviceCode>()("tutor/ios/StartDeviceCode", {
  success: DeviceGrant,
  error: ApiFailed,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      HttpClient.HttpClient,
      (http) => () =>
        HttpClientRequest.post(DEVICE_CODE_PATH).pipe(
          HttpClientRequest.bodyUrlParams({ client_id: CLIENT_ID, scope: PHONE_SCOPES }),
          HttpClient.filterStatusOk(http).execute,
          Effect.flatMap(HttpClientResponse.schemaBodyJson(DeviceGrant)),
          asApiFailed
        )
    )
  )
}

/** One answer to "was it approved yet?". */
export const DevicePoll = Schema.Union([
  Schema.TaggedStruct("Approved", {}),
  Schema.TaggedStruct("Pending", { interval: Schema.Finite }),
  Schema.TaggedStruct("Expired", {}),
  /** Someone else's account let the phone in, where the learner already signed in had to. */
  Schema.TaggedStruct("OtherAccount", {}),
  Schema.TaggedStruct("Failed", {})
])
export type DevicePoll = typeof DevicePoll.Type

const TokenAnswer = Schema.Struct({ access_token: Schema.String })
const OAuthProblem = Schema.Struct({ error: Schema.String, interval: Schema.optional(Schema.Finite) })

/** RFC 8628's answer, as what the device does next. */
export const pollOutcome = (problem: typeof OAuthProblem.Type, interval: number): DevicePoll => {
  switch (problem.error) {
    case "authorization_pending":
      return { _tag: "Pending", interval }
    case "slow_down":
      return { _tag: "Pending", interval: problem.interval ?? interval + 5 }
    case "expired_token":
    case "access_denied":
      return { _tag: "Expired" }
    default:
      return { _tag: "Failed" }
  }
}

/** What to ask, and how long to wait first, in seconds. */
export const PollArgs = { deviceCode: Schema.String, interval: Schema.Finite }

/** Asks once whether the code was approved, and answers with the token once it was. */
export const askForToken = ({ deviceCode, interval }: { readonly deviceCode: string; readonly interval: number }) =>
  Effect.gen(function* () {
    yield* Effect.sleep(`${interval} seconds`)
    const http = yield* HttpClient.HttpClient
    const body = { grant_type: DEVICE_GRANT_TYPE, device_code: deviceCode, client_id: CLIENT_ID }
    const response = yield* http.execute(
      HttpClientRequest.post(DEVICE_TOKEN_PATH).pipe(HttpClientRequest.bodyUrlParams(body))
    )
    if (response.status === 200) {
      const { access_token: token } = yield* HttpClientResponse.schemaBodyJson(TokenAnswer)(response)
      return { _tag: "Token", token } as const
    }
    return pollOutcome(yield* HttpClientResponse.schemaBodyJson(OAuthProblem)(response), interval)
  }).pipe(
    // iOS drops a call that's under way when the learner leaves for Safari to approve the code, so no answer isn't a no.
    Effect.catchIf(
      (error) => HttpClientError.isHttpClientError(error) && error.reason._tag === "TransportError",
      () => Effect.succeed<DevicePoll>({ _tag: "Pending", interval })
    )
  )

export class PollDeviceCode extends Command.Service<PollDeviceCode>()("tutor/ios/PollDeviceCode", {
  args: PollArgs,
  success: DevicePoll,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const http = yield* HttpClient.HttpClient
      const auth = yield* Auth
      return (code) =>
        Effect.gen(function* () {
          const answer = yield* askForToken(code)
          if (answer._tag !== "Token") return answer
          yield* auth.signIn(answer.token)
          return { _tag: "Approved" } as const
        }).pipe(
          Effect.orElseSucceed((): DevicePoll => ({ _tag: "Failed" })),
          Effect.provideService(HttpClient.HttpClient, http)
        )
    })
  )
}

/** Why a pasted token wasn't taken. */
export const TokenProblem = Schema.Literals(["not-a-token", "refused", "offline"])
export type TokenProblem = typeof TokenProblem.Type

/** Signs in with a token the learner pasted, once the API says who it is. Nothing is kept until it does. */
export class UseToken extends Command.Service<UseToken>()("tutor/ios/UseToken", {
  args: { token: Schema.String },
  success: Schema.Union([
    Schema.TaggedStruct("Taken", { email: Schema.NullOr(Schema.String) }),
    Schema.TaggedStruct("Refused", { problem: TokenProblem })
  ]),
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const http = yield* HttpClient.HttpClient
      const auth = yield* Auth
      return ({ token }: { readonly token: string }) =>
        Effect.gen(function* () {
          if (!looksLikeBearer(token)) return { _tag: "Refused", problem: "not-a-token" } as const
          const client = yield* Effect.provideService(clientAs(token), HttpClient.HttpClient, http)
          const me = yield* Effect.result(asApiFailed(client.open.get_me()))
          if (me._tag === "Failure") {
            return { _tag: "Refused", problem: isOffline(me.failure) ? "offline" : "refused" } as const
          }
          const kept = yield* Effect.result(auth.signIn(token))
          return kept._tag === "Success"
            ? ({ _tag: "Taken", email: me.success.email } as const)
            : ({ _tag: "Refused", problem: "not-a-token" } as const)
        })
    })
  )
}

/** Trades the code a mailed link brought back, with the request this phone kept, for a token, and signs in with it. */
export class TakeCallback extends Command.Service<TakeCallback>()("tutor/ios/TakeCallback", {
  args: { code: Schema.String },
  success: Schema.Boolean
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const http = yield* HttpClient.HttpClient
      const auth = yield* Auth
      const store = yield* SecureStore
      return ({ code }: { readonly code: string }) =>
        Effect.gen(function* () {
          const request = yield* store.get(REQUEST_KEY)
          // A link this phone never asked for signs nobody in, whoever's it is.
          if (Option.isNone(request)) return false
          const { access_token: token } = yield* HttpClientRequest.post(EMAIL_TOKEN_PATH).pipe(
            HttpClientRequest.bodyUrlParams({ client_id: CLIENT_ID, request: request.value, code }),
            HttpClient.filterStatusOk(http).execute,
            Effect.flatMap(HttpClientResponse.schemaBodyJson(TokenAnswer))
          )
          yield* auth.signIn(token)
          yield* Effect.ignore(store.remove(REQUEST_KEY))
          return true
        }).pipe(Effect.orElseSucceed(() => false))
    })
  )
}

/** Ends the sign-in here and on the server. The app forgets the token even when the server can't be reached. */
export class SignOut extends Command.Service<SignOut>()("tutor/ios/SignOut", { mode: "switch" }) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ApiClient
      const auth = yield* Auth
      return () => client.write.sign_out().pipe(Effect.ignore, Effect.andThen(auth.signOut))
    })
  )
}
