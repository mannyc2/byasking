/** Signing in and out from a screen. Every read starts over after it, since each belongs to whoever is signed in. */
import { Effect, Layer, Redacted, Schema } from "effect"
import { Command, Query } from "effect/ui"
import { Auth, DeviceCode, SignInFailed } from "./auth.ts"
import { GetPlan } from "./account.ts"
import { GetSharedCourse } from "@tutor/client/courses"
import {
  GetAgents,
  GetCourse,
  GetDueReviews,
  GetHistory,
  GetMe,
  GetSkillHistory,
  ListCourses,
  GetGrants,
  GetAccountStatus,
  GetKeyStatus,
  GetSettings,
  GetTokens
} from "@tutor/client/reads"

const auth = <A>(f: (auth: Auth["Service"]) => A) => Effect.map(Auth, f)

const theirs = [
  GetMe,
  GetAgents,
  ListCourses,
  GetDueReviews,
  GetCourse,
  GetSkillHistory,
  GetHistory,
  GetSettings,
  GetTokens,
  GetKeyStatus,
  GetAccountStatus,
  GetGrants,
  GetPlan,
  GetSharedCourse
]

/** Where the token in use comes from. */
export class GetSignIn extends Query.Service<GetSignIn>()("tutor/tui/GetSignIn", {
  success: Schema.Literals(["environment", "saved", "none"]),
  staleTime: "1 day"
}) {
  static readonly layer = this.toLayer(
    auth(
      ({ source }) =>
        () =>
          source
    )
  )
}

export class RequestCode extends Command.Service<RequestCode>()("tutor/tui/RequestCode", {
  success: DeviceCode,
  error: SignInFailed,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    auth(
      ({ requestCode }) =>
        () =>
          requestCode
    )
  )
}

/** Waits for the code to be approved in a browser. A newer code's wait takes over from an older one's. */
export class WaitForApproval extends Command.Service<WaitForApproval>()("tutor/tui/WaitForApproval", {
  args: { code: DeviceCode },
  error: SignInFailed,
  mode: "switch",
  invalidates: () => [GetSignIn, ...theirs]
}) {
  static readonly layer = this.toLayer(
    auth(
      ({ waitForApproval }) =>
        ({ code }) =>
          waitForApproval(code)
    )
  )
}

export class UseToken extends Command.Service<UseToken>()("tutor/tui/UseToken", {
  args: { token: Schema.Redacted(Schema.String) },
  error: SignInFailed,
  mode: "switch",
  invalidates: () => [GetSignIn, ...theirs]
}) {
  static readonly layer = this.toLayer(
    auth(
      ({ useToken }) =>
        ({ token }) =>
          useToken(Redacted.value(token))
    )
  )
}

export class SignOut extends Command.Service<SignOut>()("tutor/tui/SignOut", {
  error: SignInFailed,
  mode: "switch",
  invalidates: () => [GetSignIn, ...theirs]
}) {
  static readonly layer = this.toLayer(
    auth(
      ({ signOut }) =>
        () =>
          signOut
    )
  )
}

export const SignInLive = Layer.mergeAll(
  GetSignIn.layer,
  RequestCode.layer,
  WaitForApproval.layer,
  UseToken.layer,
  SignOut.layer
)
