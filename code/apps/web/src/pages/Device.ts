/**
 * Lets a device in: it shows a code and this address, and the learner, signed in here, types the code. The page says
 * what the device asked for before letting it in. The server's link to this page carries the code, so it's typed already.
 */
import { approveDevice, lookUpDevice, WaitingDevice } from "@tutor/core/capabilities/devices"
import { ApiClient, ApiFailed, asApiFailed, needsFreshSignIn } from "@tutor/core/client"
import { Text } from "@tutor/design-system/web"
import { codeCharacters, type DeviceCodeState } from "@tutor/ui/account/logic"
import { DeviceCode } from "@tutor/ui/account/web"
import { Effect, Layer, Schema } from "effect"
import { Command, Component, Head, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { SignInLink } from "./parts.ts"

/** What the device showing this code asks to do. */
export class LookUpDevice extends Command.Service<LookUpDevice>()("tutor/web/LookUpDevice", {
  args: lookUpDevice.spec.input.fields,
  success: lookUpDevice.spec.output,
  error: ApiFailed,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    Effect.map(ApiClient, (client) => (params) => asApiFailed(client.manage.look_up_device({ params })))
  )
}

/** Signs the device in as the learner signed in here. */
export class ApproveDevice extends Command.Service<ApproveDevice>()("tutor/web/ApproveDevice", {
  args: approveDevice.spec.input.fields,
  success: approveDevice.spec.output,
  error: ApiFailed,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    Effect.map(ApiClient, (client) => (params) => asApiFailed(client.manage.approve_device({ params })))
  )
}

const DeviceMessage = UiSchema.TaggedEnum({
  Typed: { typed: Schema.String },
  PressedContinue: {},
  Found: WaitingDevice.fields,
  PressedApprove: {},
  PressedDeny: {},
  Approved: {},
  NeedsSignIn: {},
  Refused: { status: Schema.Int }
})

/** How far letting the device in has got. */
const Step = Schema.TaggedUnion({
  Typing: {},
  LookingUp: {},
  /** The code is found, and the learner reads what the device asked for. */
  Asking: { ...WaitingDevice.fields, approving: Schema.Boolean },
  Approved: {},
  /** Nobody is signed in here, or not since long enough ago for a device that manages the account. */
  SignIn: { stale: Schema.Boolean }
})
type Step = typeof Step.Type
const { Approved, Asking, LookingUp, SignIn, Typing } = Step.cases

/** The code as the server prints it, "WDJB-MJHT", so the page's address reads the way the terminal shows it. */
// lint-allow separator: one code with its own dash, for the page's address, as the terminal prints it
const printed = (typed: string) => (typed.length > 4 ? `${typed.slice(0, 4)}-${typed.slice(4)}` : typed)

/** Where a signed-out learner comes back to: this page, with the code still in it. */
export const deviceReturn = (typed: string) =>
  AppRoute.Device.href({ search: typed === "" ? {} : { user_code: printed(typed) } })

/** Why the code wasn't taken, in words. A wrong code and an old one look the same to the server. */
export const refusedWords = (status: number) => {
  switch (status) {
    case 404:
      return "That code isn't waiting for approval. Check it, or start again on the device."
    case 403:
      return "This page has to be opened on the tutor's own address. Open it from the link the device gave you."
    case 0:
      return "The tutor didn't answer. Check your connection and try again."
    default:
      return "The code didn't go through. Try again."
  }
}

/** What the card says under its controls: what typing the code does, or what to do next. */
const Foot = <M>(h: Html.H<M>, step: Step, typed: string) => {
  switch (step._tag) {
    case "Approved":
      return Text(h).attr("role", "status").children("Go back to it. It signs in by itself within a few seconds.")
    case "SignIn":
      return Text(h)
        .attr("role", "alert")
        .children(
          SignInLink(h, deviceReturn(typed)),
          step.stale
            ? " again first. This device asks to manage your account, which needs a sign-in from the last ten minutes."
            : " here first, then the code goes through."
        )
    case "Typing":
      return Text(h, { role: "small", tone: "quiet" }).children(
        "The code ties the device to the account signed in here. Only type one a device of yours shows."
      )
    case "Asking":
    case "LookingUp":
      return null
  }
}

const refused = (error: ApiFailed) => {
  if (needsFreshSignIn(error)) return DeviceMessage.NeedsSignIn()
  return DeviceMessage.Refused({ status: error.status })
}

/** The page for typing a device's code. A code in the address, under either name, is typed already. */
export const DevicePage = Html.component({
  name: "DevicePage",
  props: Schema.Struct({ user_code: Schema.optional(Schema.String), code: Schema.optional(Schema.String) }),
  model: Schema.Struct({ typed: Schema.String, step: Step, error: Schema.NullOr(Schema.String) }),
  message: DeviceMessage
})
  .make({
    init: ($) => ({
      typed: codeCharacters($.props.user_code ?? $.props.code ?? "").slice(0, 8),
      step: Typing.make({}),
      error: null
    }),
    update: {
      Typed: ($, { typed }) =>
        $.model.step._tag === "Approved"
          ? $.model
          : $.evolve({ typed: typed.slice(0, 8), step: Typing.make({}), error: null }),
      PressedContinue: ($) =>
        $.model.step._tag === "LookingUp" || $.model.step._tag === "Approved" || $.model.typed.length !== 8
          ? $.model
          : $.evolve({ step: LookingUp.make({}), error: null }).run(
              LookUpDevice.make({ userCode: printed($.model.typed) }).pipe(
                Command.match({
                  onSuccess: ({ scopes }) => DeviceMessage.Found({ scopes }),
                  onFailure: refused
                })
              )
            ),
      Found: ($, { scopes }) => $.evolve({ step: Asking.make({ scopes, approving: false }) }),
      PressedApprove: ($) => {
        const { step, typed } = $.model
        if (step._tag !== "Asking" || step.approving) return $.model
        return $.evolve({ step: { ...step, approving: true } }).run(
          ApproveDevice.make({ userCode: printed(typed) }).pipe(
            Command.match({ onSuccess: () => DeviceMessage.Approved(), onFailure: refused })
          )
        )
      },
      // The code runs out by itself on the device.
      PressedDeny: ($) => $.evolve({ typed: "", step: Typing.make({}), error: null }),
      Approved: ($) => $.evolve({ step: Approved.make({}) }),
      NeedsSignIn: ($) => $.evolve({ step: SignIn.make({ stale: true }), error: null }),
      Refused: ($, { status }) =>
        status === 401
          ? $.evolve({ step: SignIn.make({ stale: false }), error: null })
          : $.evolve({ step: Typing.make({}), error: refusedWords(status) })
    },
    head: () => [Head.title("Sign in a device")],
    view: (h, { error, step, typed }) => {
      const state: DeviceCodeState = step._tag === "Approved" ? { _tag: "Approved" } : { _tag: "Waiting" }
      const foot = Foot(h, step, typed)
      const asks =
        step._tag === "Asking"
          ? { ...step, onApprove: DeviceMessage.PressedApprove(), onDeny: DeviceMessage.PressedDeny() }
          : undefined
      return h.div.class("st-device").children(
        DeviceCode(
          h,
          {
            key: "device",
            side: "enter",
            state,
            typed,
            error: error ?? undefined,
            asks,
            onType: (value) => DeviceMessage.Typed({ typed: value }),
            onSubmit: DeviceMessage.PressedContinue()
          },
          foot === null ? {} : { foot }
        )
      )
    }
  })
  .pipe(Component.provide(Layer.mergeAll(LookUpDevice.layer, ApproveDevice.layer).pipe(Layer.provide(ApiClient.layer))))
