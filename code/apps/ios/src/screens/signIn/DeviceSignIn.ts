/**
 * Signing in by a code. The phone shows one, the learner types it on the
 * site, on another device or in Safari on this one, and the phone asks every
 * few seconds until it hears that it was let in. A learner who's signed in
 * already does the same to renew it.
 */
import { Native } from "@effect/ui-native"
import { Linking, Share } from "@effect/ui-native/kit"
import { Notice, Pressable, Text } from "@tutor/design-system/native"
import { DeviceCode } from "@tutor/ui/account/native"
import { Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { RenewSignIn } from "../../services/freshSignIn.ts"
import { PlayHaptic } from "../../services/haptics.ts"
import { DeviceGrant, DevicePoll, PollDeviceCode, StartDeviceCode } from "../../services/signIn.ts"

const DeviceMessage = UiSchema.TaggedEnum({
  Started: { grant: DeviceGrant },
  Refused: {},
  Polled: { poll: DevicePoll },
  PressedShare: {},
  PressedOpen: {},
  PressedRestart: {}
})

const DeviceEvents = UiSchema.TaggedEnum({
  /** The phone holds the new sign-in. */
  SignedIn: {}
})

const DeviceModel = Schema.Struct({
  grant: Schema.NullOr(DeviceGrant),
  state: Schema.Literals(["Starting", "Waiting", "Approved", "Expired", "OtherAccount", "Failed"]),
  copied: Schema.Boolean
})
type DeviceModel = typeof DeviceModel.Type

const starting: DeviceModel = { grant: null, state: "Starting", copied: false }

const start = () =>
  StartDeviceCode.make().pipe(
    Command.match({
      onSuccess: (grant) => DeviceMessage.Started({ grant }),
      onFailure: () => DeviceMessage.Refused()
    })
  )

const poll = (grant: DeviceGrant, interval: number, renew: boolean) => {
  const code = { deviceCode: grant.device_code, interval }
  const heard = Command.map((answer: DevicePoll) => DeviceMessage.Polled({ poll: answer }))
  return renew ? RenewSignIn.make(code).pipe(heard) : PollDeviceCode.make(code).pipe(heard)
}

/** Where the code goes, with the code in the link when the server gives one. */
const pageOf = (grant: DeviceGrant) => grant.verification_uri_complete ?? grant.verification_uri

/** "tutor.byasking.com/device", from where the server says to go. */
const shortAddress = (uri: string) => uri.replace(/^https?:\/\//, "").replace(/\/$/, "")

const restart = DeviceMessage.PressedRestart()

export const DeviceSignIn = Native.component({
  name: "DeviceSignIn",
  /** `renew` for a learner who's signed in, whose own account has to let the phone in again. */
  props: Schema.Struct({ renew: Schema.Boolean }),
  model: DeviceModel,
  message: DeviceMessage,
  events: DeviceEvents
})
  .make({
    init: ($) => $.set(starting).run(start()),
    update: {
      Started: ($, { grant }) => $.evolve({ grant, state: "Waiting" }).run(poll(grant, grant.interval, $.props.renew)),
      Refused: ($) => $.evolve({ state: "Failed" }),
      Polled: ($, { poll: answer }) => {
        switch (answer._tag) {
          case "Pending":
            return $.model.grant === null ? $.model : $.run(poll($.model.grant, answer.interval, $.props.renew))
          case "Approved":
            return $.evolve({ state: "Approved" })
              .run(PlayHaptic.make({ kind: "success" }).pipe(Command.asNoop))
              .emit(DeviceEvents.SignedIn())
          default:
            return $.evolve({ state: answer._tag })
        }
      },
      PressedShare: ($) => {
        const { grant } = $.model
        if (grant === null) return $.model
        return $.evolve({ copied: true }).run(
          Share.Share.make({ url: pageOf(grant), message: `Sign in By Asking with ${grant.user_code}` }).pipe(
            Command.asNoop
          )
        )
      },
      // The address is on the screen too, for a phone that can't open it.
      PressedOpen: ($) =>
        $.model.grant === null
          ? $.model
          : $.run(Linking.Open.make({ url: pageOf($.model.grant) }).pipe(Command.asNoop)),
      PressedRestart: ($) => $.set(starting).run(start())
    },
    view: (h, { copied, grant, state }) => {
      if (state === "OtherAccount") {
        return Notice(h, {
          text: "That was another account.",
          detail: "Nothing changed on this phone. On the site, sign in to the account you use here, then try again.",
          action: { label: "Get a new code", onPress: restart }
        })
      }
      if (grant === null) {
        return state === "Failed"
          ? Notice(h, {
              text: "A code couldn't be made.",
              detail: "Check your connection and try again.",
              action: { label: "Try again", onPress: restart }
            })
          : Text(h, { tone: "quiet" }).children("Asking the tutor for a code")
      }
      return DeviceCode(
        h,
        {
          key: "device",
          side: "show",
          code: grant.user_code,
          address: shortAddress(grant.verification_uri),
          copied,
          onCopy: DeviceMessage.PressedShare(),
          onRestart: restart,
          state: { _tag: state === "Approved" || state === "Waiting" ? state : "Expired" }
        },
        state === "Waiting"
          ? {
              foot: Pressable(h, {
                label: "Open the page on this phone",
                emphasis: "bare",
                onPress: DeviceMessage.PressedOpen()
              })
            }
          : {}
      )
    }
  })
  .pipe(Component.provide([StartDeviceCode.layer, PollDeviceCode.layer, RenewSignIn.layer, PlayHaptic.layer]))
