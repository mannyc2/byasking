/**
 * The ways in. A magic link mailed to the learner opens the app with a token
 * (`byasking://auth/callback?token=…`); a device code is approved on the site
 * from any signed-in browser (RFC 8628); and a personal token from Settings
 * can be pasted. Each ends with a token in the vault.
 */
import { Effect, Layer, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { Command } from "effect/ui"
import { AUTH_CALLBACK } from "../routes.ts"
import { ApiFailed, asApiFailed, get, jsonCall } from "./api.ts"
import { Auth, looksLikeBearer } from "./auth.ts"
import { Me } from "./queries.ts"

/** Asks the API to mail a sign-in link that comes back to the app. */
export const MAGIC_LINK_PATH = "/auth/sign-in"
export const SIGN_OUT_PATH = "/auth/sign-out"
export const DEVICE_CODE_PATH = "/oauth/device/code"
export const DEVICE_TOKEN_PATH = "/oauth/device/token"
export const DEVICE_GRANT_TYPE = "urn:ietf:params:oauth:grant-type:device_code"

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

/** Where the link sends the learner: the app, and the screen sign-in was asked for, so they land there. */
export const callbackFor = (returnTo: string | undefined) =>
  returnTo === undefined ? AUTH_CALLBACK : `${AUTH_CALLBACK}?return_to=${encodeURIComponent(returnTo)}`

export class RequestLink extends Command.Service<RequestLink>()("tutor/ios/RequestLink", {
  args: { email: Schema.String, returnTo: Schema.optional(Schema.String) },
  success: LinkOutcome,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      HttpClient.HttpClient,
      (http) =>
        ({ email, returnTo }: { readonly email: string; readonly returnTo?: string | undefined }) => {
          const request = HttpClientRequest.post(MAGIC_LINK_PATH).pipe(
            HttpClientRequest.bodyJsonUnsafe({ email: email.trim(), callbackURL: callbackFor(returnTo) })
          )
          return HttpClient.filterStatusOk(http)
            .execute(request)
            .pipe(
              asApiFailed,
              Effect.match({
                onSuccess: (): LinkOutcome => ({ _tag: "Sent" }),
                onFailure: (e) => linkProblem(e.status)
              })
            )
        }
    )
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
        jsonCall(DeviceGrant, HttpClientRequest.post(DEVICE_CODE_PATH)).pipe(
          Effect.provideService(HttpClient.HttpClient, http)
        )
    )
  )
}

/** One answer to "was it approved yet?". */
export const DevicePoll = Schema.Union([
  Schema.TaggedStruct("Approved", {}),
  Schema.TaggedStruct("Pending", { interval: Schema.Finite }),
  Schema.TaggedStruct("Expired", {}),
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

export class PollDeviceCode extends Command.Service<PollDeviceCode>()("tutor/ios/PollDeviceCode", {
  args: { deviceCode: Schema.String, interval: Schema.Finite },
  success: DevicePoll,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const http = yield* HttpClient.HttpClient
      const auth = yield* Auth
      return ({ deviceCode, interval }: { readonly deviceCode: string; readonly interval: number }) =>
        Effect.gen(function* () {
          yield* Effect.sleep(`${interval} seconds`)
          const body = { grant_type: DEVICE_GRANT_TYPE, device_code: deviceCode }
          const response = yield* http.execute(
            HttpClientRequest.post(DEVICE_TOKEN_PATH).pipe(HttpClientRequest.bodyUrlParams(body))
          )
          if (response.status === 200) {
            const { access_token } = yield* HttpClientResponse.schemaBodyJson(TokenAnswer)(response)
            yield* auth.signIn(access_token)
            return { _tag: "Approved" } as const
          }
          const problem = yield* HttpClientResponse.schemaBodyJson(OAuthProblem)(response)
          return pollOutcome(problem, interval)
        }).pipe(Effect.orElseSucceed((): DevicePoll => ({ _tag: "Failed" })))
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
          // Asked with this token alone: the app holds none while signed out.
          const me = yield* Effect.result(
            jsonCall(Me, HttpClientRequest.bearerToken(get("/api/me"), token)).pipe(
              Effect.provideService(HttpClient.HttpClient, http)
            )
          )
          if (me._tag === "Failure") {
            return { _tag: "Refused", problem: me.failure.status === 0 ? "offline" : "refused" } as const
          }
          const kept = yield* Effect.result(auth.signIn(token))
          return kept._tag === "Success"
            ? ({ _tag: "Taken", email: me.success.email } as const)
            : ({ _tag: "Refused", problem: "not-a-token" } as const)
        })
    })
  )
}

/** Keeps the token a magic link brought back. */
export class TakeCallback extends Command.Service<TakeCallback>()("tutor/ios/TakeCallback", {
  args: { token: Schema.String },
  success: Schema.Boolean
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      Auth,
      (auth) =>
        ({ token }: { readonly token: string }) =>
          Effect.as(auth.signIn(token), true).pipe(Effect.orElseSucceed(() => false))
    )
  )
}

/** Ends the sign-in here and on the server. The app forgets the token even when the server can't be reached. */
export class SignOut extends Command.Service<SignOut>()("tutor/ios/SignOut", { mode: "switch" }) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const http = yield* HttpClient.HttpClient
      const auth = yield* Auth
      return () =>
        http
          .execute(HttpClientRequest.post(SIGN_OUT_PATH).pipe(HttpClientRequest.bodyJsonUnsafe({})))
          .pipe(Effect.ignore, Effect.andThen(auth.signOut))
    })
  )
}

export const SignInLive = Layer.mergeAll(
  RequestLink.layer,
  StartDeviceCode.layer,
  PollDeviceCode.layer,
  UseToken.layer,
  TakeCallback.layer,
  SignOut.layer
)
