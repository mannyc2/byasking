/**
 * Signing in. The age gate first, then an email for a link that comes back to
 * the app as a deep link, which `CallbackScreen` takes. A code for another
 * device, or a pasted personal token, does when the mail can't be opened
 * here. Once the bearer is kept, the root opens the screen sign-in was for.
 */
import { Native } from "@effect/ui-native"
import { Share } from "@effect/ui-native/kit"
import { checkAge } from "@tutor/ui/account/logic"
import { DateTime, Redacted, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component } from "effect/ui"
import { AgeGateLive, GetAgeAnswer, KeepAgeAnswer } from "../services/ageGate.ts"
import { PlayHaptic } from "../services/haptics.ts"
import { PollDeviceCode, RequestLink, SignInLive, StartDeviceCode, UseToken } from "../services/signIn.ts"
import type { DeviceGrant, LinkOutcome } from "../services/signIn.ts"
import { MIN_AGE, RETRY_MINUTES, SignInMessage, SignInModel } from "./signIn/model.ts"
import { SignInView } from "./signIn/view.ts"

export { CallbackScreen } from "./CallbackScreen.ts"

const started = (): SignInModel => ({
  step: "age",
  birth: "",
  age: { _tag: "Asking" },
  kept: "none",
  email: "",
  link: { _tag: "Idle" },
  waiting: { _tag: "Waiting" },
  device: { grant: null, state: "Starting", copied: false },
  token: Redacted.make(""),
  tokenProblem: null,
  checkingToken: false
})

const poll = (grant: DeviceGrant, interval: number) =>
  PollDeviceCode.make({ deviceCode: grant.device_code, interval }).pipe(
    Command.map((answer) => SignInMessage.Polled({ poll: answer }))
  )

const startDevice = () =>
  StartDeviceCode.make().pipe(
    Command.match({
      onSuccess: (grant) => SignInMessage.DeviceStarted({ grant }),
      onFailure: () => SignInMessage.DeviceRefused()
    })
  )

const felt = (kind: "success" | "warning" | "error") => PlayHaptic.make({ kind }).pipe(Command.asNoop)

export const SignInScreen = Native.component({
  name: "SignInScreen",
  props: Schema.Struct({
    returnTo: Schema.optional(Schema.String),
    expired: Schema.Boolean,
    now: Schema.NullOr(Schema.DateTimeZoned)
  }),
  model: SignInModel,
  message: SignInMessage,
  queries: {
    known: {
      query: GetAgeAnswer,
      args: () => ({}),
      onChange: (known) => (AsyncResult.isSuccess(known) && known.value !== null ? SignInMessage.KnewAge() : undefined)
    }
  }
})
  .make({
    init: started,
    update: {
      TypedBirth: ($, { value }) =>
        $.evolve({ birth: value, age: $.model.age._tag === "Blocked" ? $.model.age : { _tag: "Asking" } }),
      PressedContinue: ($) => {
        // A Blocked answer stays: typing another date doesn't get round it.
        if ($.props.now === null || $.model.age._tag === "Blocked") return $
        const check = checkAge({ value: $.model.birth, now: $.props.now, minAge: MIN_AGE })
        switch (check._tag) {
          case "Invalid":
            return $.evolve({ age: { _tag: "Asking", problem: check.problem } }).run(felt("warning"))
          case "Blocked":
            return $.evolve({ age: { _tag: "Blocked" } })
          case "Passed":
            return $.evolve({ age: { _tag: "Passed" }, step: "email" }).run(
              KeepAgeAnswer.make({ birth: $.model.birth }).pipe(Command.asNoop)
            )
        }
      },
      // This device passed the gate before: no need to ask again, unless the learner set that answer aside.
      KnewAge: ($) =>
        $.model.kept !== "none" || $.model.step !== "age" || $.model.age._tag !== "Asking" || $.model.birth !== ""
          ? $
          : $.evolve({ age: { _tag: "Passed" }, step: "email", kept: "used" }),
      PressedAgeAgain: ($) => $.evolve({ step: "age", age: { _tag: "Asking" }, birth: "", kept: "ignored" }),
      TypedEmail: ($, { email }) =>
        $.evolve({ email, link: $.model.link._tag === "Failed" ? { _tag: "Idle" } : $.model.link }),
      PressedSend: ($) =>
        $.evolve({ link: { _tag: "Sending" } }).run(
          RequestLink.make({ email: $.model.email, returnTo: $.props.returnTo }).pipe(
            Command.map((outcome) => SignInMessage.LinkAnswered({ outcome, again: false }))
          )
        ),
      LinkAnswered: ($, { again, outcome }) => {
        const retryAt = DateTime.toUtc(DateTime.add($.props.now ?? DateTime.nowUnsafe(), { minutes: RETRY_MINUTES }))
        if (again) return $.evolve({ waiting: waitingAfter(outcome, retryAt) })
        const link = linkAfter(outcome, retryAt)
        return outcome._tag === "Sent"
          ? $.evolve({ link, step: "check", waiting: { _tag: "Waiting" } }).run(felt("success"))
          : $.evolve({ link }).run(felt("error"))
      },
      PressedResend: ($) =>
        $.run(
          RequestLink.make({ email: $.model.email, returnTo: $.props.returnTo }).pipe(
            Command.map((outcome) => SignInMessage.LinkAnswered({ outcome, again: true }))
          )
        ),
      PressedChangeEmail: ($) => $.evolve({ step: "email", link: { _tag: "Idle" } }),
      PressedDevice: ($) =>
        $.evolve({ step: "device", device: { grant: null, state: "Starting", copied: false } }).run(startDevice()),
      PressedRestart: ($) => $.evolve({ device: { grant: null, state: "Starting", copied: false } }).run(startDevice()),
      DeviceStarted: ($, { grant }) => {
        return $.evolve({ device: { grant, state: "Waiting", copied: false } }).run(poll(grant, grant.interval))
      },
      DeviceRefused: ($) => $.evolve({ device: { ...$.model.device, state: "Failed" } }),
      Polled: ($, { poll: answer }) => {
        const device = $.model.device
        switch (answer._tag) {
          case "Pending":
            return device.grant === null ? $ : $.run(poll(device.grant, answer.interval))
          case "Approved":
            // The root sees the bearer arrive and opens the screen sign-in was for.
            return $.evolve({ device: { ...device, state: "Approved" } }).run(felt("success"))
          case "Expired":
            return $.evolve({ device: { ...device, state: "Expired" } })
          case "Failed":
            return $.evolve({ device: { ...device, state: "Failed" } })
        }
      },
      PressedShare: ($) => {
        const grant = $.model.device.grant
        if (grant === null) return $
        const url = grant.verification_uri_complete ?? grant.verification_uri
        return $.evolve({ device: { ...$.model.device, copied: true } }).run(
          Share.Share.make({ url, message: `Sign in By Asking with ${grant.user_code}` }).pipe(Command.asNoop)
        )
      },
      PressedToken: ($) => $.evolve({ step: "token", tokenProblem: null }),
      TypedToken: ($, { token }) => $.evolve({ token, tokenProblem: null }),
      PressedUseToken: ($) =>
        $.evolve({ checkingToken: true, tokenProblem: null }).run(
          UseToken.make({ token: Redacted.value($.model.token).trim() }).pipe(
            Command.map((answer) =>
              SignInMessage.TokenAnswered({ problem: answer._tag === "Taken" ? null : answer.problem })
            )
          )
        ),
      TokenAnswered: ($, { problem }) =>
        $.evolve({ checkingToken: false, tokenProblem: problem }).run(felt(problem === null ? "success" : "error")),
      PressedEmail: ($) => $.evolve({ step: $.model.age._tag === "Passed" ? "email" : "age" })
    },
    view: (h, model) => SignInView(h, model, h.props)
  })
  .pipe(Component.provide([SignInLive, PlayHaptic.layer, AgeGateLive]))

const linkAfter = (outcome: LinkOutcome, retryAt: DateTime.Utc): SignInModel["link"] => {
  switch (outcome._tag) {
    case "Sent":
      return { _tag: "Sent" }
    case "Limited":
      return { _tag: "Limited", retryAt }
    case "Failed":
      return { _tag: "Failed", message: outcome.message }
  }
}

const waitingAfter = (outcome: LinkOutcome, until: DateTime.Utc): SignInModel["waiting"] =>
  outcome._tag === "Sent" ? { _tag: "Resent" } : { _tag: "ResendLater", until }
