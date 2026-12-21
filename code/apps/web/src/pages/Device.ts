/**
 * Lets a terminal in: `byasking login` prints a code and this address, and the learner, signed in here, types the code.
 * The server's link to this page carries the code, so it's typed already.
 */
import { Stack, Text } from "@tutor/design-system/web"
import type { DeviceCodeState } from "@tutor/ui/account/logic"
import { codeCharacters } from "@tutor/ui/account/logic"
import { DeviceCode } from "@tutor/ui/account/web"
import { Context, Effect, Layer, Schema } from "effect"
import { HttpClient } from "effect/http"
import { Command, Component, Head, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { ApiFailed } from "../services/apiClient.ts"
import { jsonCall, send } from "../services/http.ts"
import { SignInLink } from "./parts.ts"

const Approved = Schema.Struct({ approved: Schema.Boolean })

/** The server's half: it ties the code to the learner signed in here. */
export class DeviceApi extends Context.Service<
  DeviceApi,
  { readonly approve: (userCode: string) => Effect.Effect<typeof Approved.Type, ApiFailed> }
>()("@tutor/web/pages/Device/DeviceApi") {
  static readonly layerHttp = Layer.effect(
    DeviceApi,
    Effect.map(HttpClient.HttpClient, (http) => ({
      approve: (userCode: string) =>
        Effect.provideService(
          jsonCall(Approved, send("POST", "/oauth/device/approve", { user_code: userCode })),
          HttpClient.HttpClient,
          http
        )
    }))
  )
}

export class ApproveDevice extends Command.Service<ApproveDevice>()("tutor/web/ApproveDevice", {
  args: { userCode: Schema.String },
  success: Approved,
  error: ApiFailed,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      DeviceApi,
      (api) =>
        ({ userCode }) =>
          api.approve(userCode)
    )
  )
}

const DeviceMessage = UiSchema.TaggedEnum({
  Typed: { typed: Schema.String },
  PressedContinue: {},
  Approved: {},
  Refused: { status: Schema.Int }
})

const Step = Schema.Literals(["typing", "sending", "approved", "signedOut"])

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
      step: "typing" as const,
      error: null
    }),
    update: {
      Typed: ($, { typed }) =>
        $.model.step === "approved" ? $.model : $.evolve({ typed: typed.slice(0, 8), step: "typing", error: null }),
      PressedContinue: ($) =>
        $.model.step === "sending" || $.model.step === "approved" || $.model.typed.length !== 8
          ? $.model
          : $.evolve({ step: "sending", error: null }).run(
              ApproveDevice.make({ userCode: printed($.model.typed) }).pipe(
                Command.match({
                  onSuccess: () => DeviceMessage.Approved(),
                  onFailure: ({ status }) => DeviceMessage.Refused({ status })
                })
              )
            ),
      Approved: ($) => $.evolve({ step: "approved" }),
      Refused: ($, { status }) =>
        status === 401
          ? $.evolve({ step: "signedOut", error: null })
          : $.evolve({ step: "typing", error: refusedWords(status) })
    },
    head: () => [Head.title("Sign in a device")],
    view: (h, model) => {
      const state: DeviceCodeState = model.step === "approved" ? { _tag: "Approved" } : { _tag: "Waiting" }
      return Stack(h, { gap: 5 })
        .class("st-device")
        .children(
          DeviceCode(h, {
            key: "device",
            side: "enter",
            state,
            typed: model.typed,
            error: model.error ?? undefined,
            onType: (typed) => DeviceMessage.Typed({ typed }),
            onSubmit: DeviceMessage.PressedContinue()
          }),
          model.step === "approved" &&
            Text(h)
              .attr("role", "status")
              .children("Go back to your terminal. It signs in by itself within a few seconds."),
          model.step === "signedOut" &&
            Text(h)
              .attr("role", "alert")
              .children(SignInLink(h, deviceReturn(model.typed)), " here first, then the code goes through."),
          model.step === "typing" &&
            Text(h, { role: "small", tone: "quiet" }).children(
              "The code ties the device to the account signed in here. Only type one a device of yours shows."
            )
        )
    }
  })
  .pipe(Component.provide(ApproveDevice.layer.pipe(Layer.provide(DeviceApi.layerHttp))))
