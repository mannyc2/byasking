/**
 * Sign-in's state. First the age gate, then the email that gets a link, then
 * the wait for it. A learner whose mail is on another device can show a code
 * there instead, or paste a personal token from the web's Settings.
 */
import { minimumAges } from "@tutor/ui/account/logic"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { DeviceGrant, DevicePoll, LinkOutcome, TokenProblem } from "../../services/signIn.ts"

export const Step = Schema.Literals(["age", "email", "check", "device", "token"])
export type Step = typeof Step.Type

/** The link asked for: as the form shows it. */
export const Link = Schema.Union([
  Schema.TaggedStruct("Idle", {}),
  Schema.TaggedStruct("Sending", {}),
  Schema.TaggedStruct("Sent", {}),
  Schema.TaggedStruct("Failed", { message: Schema.String }),
  Schema.TaggedStruct("Limited", { retryAt: Schema.DateTimeUtc })
])

/** After it went: as the wait for it shows it. */
export const Waiting = Schema.Union([
  Schema.TaggedStruct("Waiting", {}),
  Schema.TaggedStruct("Resent", {}),
  Schema.TaggedStruct("ResendLater", { until: Schema.DateTimeUtc })
])

export const Age = Schema.Union([
  Schema.TaggedStruct("Asking", { problem: Schema.optional(Schema.String) }),
  Schema.TaggedStruct("Passed", {}),
  Schema.TaggedStruct("Blocked", {})
])

/** The code shown for another device to approve. */
export const Device = Schema.Struct({
  grant: Schema.NullOr(DeviceGrant),
  state: Schema.Literals(["Starting", "Waiting", "Approved", "Expired", "Failed"]),
  copied: Schema.Boolean
})
export type Device = typeof Device.Type

export const SignInModel = Schema.Struct({
  step: Step,
  birth: Schema.String,
  age: Age,
  /** Whether the answer kept on this device let the gate be skipped, or was set aside to answer again. */
  kept: Schema.Literals(["none", "used", "ignored"]),
  email: Schema.String,
  link: Link,
  waiting: Waiting,
  device: Device,
  token: Schema.Redacted(Schema.String),
  /** Why the pasted token wasn't taken, or `null`. */
  tokenProblem: Schema.NullOr(TokenProblem),
  checkingToken: Schema.Boolean
})
export type SignInModel = typeof SignInModel.Type

export const SignInMessage = UiSchema.TaggedEnum({
  TypedBirth: { value: Schema.String },
  PressedContinue: {},
  KnewAge: {},
  PressedAgeAgain: {},
  TypedEmail: { email: Schema.String },
  PressedSend: {},
  LinkAnswered: { outcome: LinkOutcome, again: Schema.Boolean },
  PressedResend: {},
  PressedChangeEmail: {},
  PressedDevice: {},
  DeviceStarted: { grant: DeviceGrant },
  DeviceRefused: {},
  Polled: { poll: DevicePoll },
  PressedShare: {},
  PressedRestart: {},
  PressedToken: {},
  TypedToken: { token: Schema.Redacted(Schema.String) },
  PressedUseToken: {},
  TokenAnswered: { problem: Schema.NullOr(TokenProblem) },
  PressedEmail: {}
})
export type SignInMessage = typeof SignInMessage.Type

/** The youngest a learner may be anywhere the app is sold, where no law says otherwise. */
export const MIN_AGE = minimumAges.other

/** How long a 429 holds off another link, when the server doesn't say. */
export const RETRY_MINUTES = 1

export const tokenWords: Record<TokenProblem, string> = {
  "not-a-token": "That doesn't look like a token. Mint one on the web, in Settings, under Tokens.",
  refused: "The tutor didn't accept that token. It may have been revoked.",
  offline: "The tutor can't be reached. Check your connection and try again."
}

/** "tutor.byasking.com/device", from where the server says to go. */
export const shortAddress = (uri: string) => uri.replace(/^https?:\/\//, "").replace(/\/$/, "")
