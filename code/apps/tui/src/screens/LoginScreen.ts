import { OpenTui, OpenTuiCommand } from "@effect/ui-opentui"
import { Disclosure, Pressable, SecretField, Stack } from "@tutor/design-system/tui"
import type { DeviceCodeState } from "@tutor/ui/account/logic"
import { DeviceCode } from "@tutor/ui/account/tui"
import { Redacted, Schema } from "effect"
import { Command, Component, Router, UiSchema } from "effect/ui"
import { DeviceCode as Code, SignInFailed } from "../auth.ts"
import { TuiRoute } from "../routes.ts"
import { RequestCode, UseToken, WaitForApproval } from "../signIn.ts"
import { Loading, Problem, Screen } from "./parts.ts"

const State = Schema.TaggedUnion({
  Asking: {},
  Waiting: { code: Code },
  Expired: {},
  Failed: { message: Schema.String },
  Approved: {}
})

const Message = UiSchema.TaggedEnum({
  GotCode: { code: Code },
  FailedSignIn: { error: SignInFailed },
  Approved: {},
  PressedCopy: {},
  Copied: {},
  PressedRestart: {},
  ToggledToken: { open: Schema.Boolean },
  TypedToken: { token: Schema.Redacted(Schema.String) },
  PressedUse: {},
  RefusedToken: { reason: Schema.String }
})

const asking = () =>
  RequestCode.make().pipe(
    Command.match({
      onSuccess: (code) => Message.GotCode({ code }),
      onFailure: (error) => Message.FailedSignIn({ error })
    })
  )

/**
 * Signing in. It shows a code at once and waits for it to be approved in a browser, or takes a personal token.
 * Then the learner is back where they were, or on Today.
 */
export const LoginScreen = OpenTui.component({
  name: "LoginScreen",
  /** Whether it opened over another screen, to go back to. */
  props: Schema.Struct({ over: Schema.Boolean }),
  model: Schema.Struct({
    state: State,
    copied: Schema.Boolean,
    pasting: Schema.Boolean,
    token: Schema.Redacted(Schema.String),
    refused: Schema.NullOr(Schema.String)
  }),
  message: Message
}).make({
  init: ($) =>
    $.set({
      state: State.cases.Asking.make({}),
      copied: false,
      pasting: false,
      token: Redacted.make(""),
      refused: null
    }).run(asking()),
  update: {
    GotCode: ($, { code }) =>
      $.evolve({ state: State.cases.Waiting.make({ code }), copied: false }).run(
        WaitForApproval.make({ code }).pipe(
          Command.match({
            onSuccess: () => Message.Approved(),
            onFailure: (error) => Message.FailedSignIn({ error })
          })
        )
      ),
    FailedSignIn: ($, { error }) =>
      $.evolve({
        state:
          error.reason === "expired"
            ? State.cases.Expired.make({})
            : State.cases.Failed.make({ message: error.message })
      }),
    Approved: ($) => {
      const signedIn = $.evolve({ state: State.cases.Approved.make({}), token: Redacted.make("") })
      return signedIn.run(
        ($.props.over ? Router.Back.make() : Router.replace(TuiRoute, TuiRoute.Today())).pipe(Command.asNoop)
      )
    },
    PressedCopy: ($) =>
      $.model.state._tag === "Waiting"
        ? $.run(
            OpenTuiCommand.WriteClipboardText.make({ text: $.model.state.code.user_code }).pipe(
              Command.map(({ status }) =>
                status === "written" || status === "sent" ? Message.Copied() : Component.noop
              )
            )
          )
        : $.model,
    Copied: ($) => $.evolve({ copied: true }),
    PressedRestart: ($) => $.evolve({ state: State.cases.Asking.make({}) }).run(asking()),
    ToggledToken: ($, { open }) => $.evolve({ pasting: open }),
    TypedToken: ($, { token }) => $.evolve({ token, refused: null }),
    PressedUse: ($) =>
      $.run(
        UseToken.make({ token: $.model.token }).pipe(
          Command.match({
            onSuccess: () => Message.Approved(),
            onFailure: ({ message }) => Message.RefusedToken({ reason: message })
          })
        )
      ),
    RefusedToken: ($, { reason }) => $.evolve({ refused: reason })
  },
  view: (h, { copied, pasting, refused, state, token }) => {
    const code = state._tag === "Waiting" ? state.code : undefined
    const shown: DeviceCodeState =
      state._tag === "Waiting" || state._tag === "Approved" ? { _tag: state._tag } : { _tag: "Expired" }
    return Stack(h, { gap: 8 }).children(
      state._tag === "Asking"
        ? Screen(h, "Sign in", Loading(h, "Getting a code.", 2))
        : state._tag === "Failed"
          ? Screen(h, "Sign in", [
              Problem(h, state.message),
              Pressable(h, { label: "Try again", emphasis: "primary", onPress: Message.PressedRestart() })
            ])
          : DeviceCode(h, {
              key: "device",
              side: "show",
              state: shown,
              code: code?.user_code ?? "",
              address: code?.verification_uri ?? "",
              copied,
              onCopy: Message.PressedCopy(),
              onRestart: Message.PressedRestart()
            }),
      state._tag !== "Approved" &&
        Disclosure(
          h,
          {
            key: "token",
            label: "Use a personal token instead",
            open: pasting,
            onToggle: (open) => Message.ToggledToken({ open })
          },
          Stack(h, { gap: 4 }).children(
            SecretField(h, {
              key: "pasted",
              label: "Your token",
              placeholder: "Paste a token that starts with stp_",
              value: token,
              error: refused ?? undefined,
              onUpdate: (typed) => Message.TypedToken({ token: typed })
            }),
            Pressable(h, {
              label: "Sign in with this token",
              disabled: Redacted.value(token).trim() === "",
              onPress: Message.PressedUse()
            })
          )
        )
    )
  }
})
