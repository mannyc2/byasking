import { Context, Effect, Layer, Option, Schema } from "effect"
import { defineContract } from "@tutor/capability"
import { Declared, UnknownDeviceCode } from "../declared.ts"
import { Scope } from "../principal.ts"
import { afterSignIn, RecentSignIn } from "../signIn.ts"

/** The code a device shows, as the learner typed it: case, spaces and the dash don't count. */
export const UserCode = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(20))

/** What a device that is waiting to sign in asks to do. */
export const WaitingDevice = Schema.Struct({ scopes: Schema.Array(Scope) })
export type WaitingDevice = typeof WaitingDevice.Type

/** The devices waiting for the caller to let them in, each found by the code it shows (RFC 8628). */
export class DeviceCodes extends Context.Service<
  DeviceCodes,
  {
    /** None once the code has expired, or when no device ever showed it. */
    readonly find: (userCode: string) => Effect.Effect<Option.Option<WaitingDevice>>
    /** Signs the device in as the caller. Whether it was still waiting. */
    readonly approve: (userCode: string) => Effect.Effect<boolean>
  }
>()("@tutor/core/capabilities/devices/DeviceCodes") {}

const Entered = Schema.Struct({ userCode: UserCode })

export const lookUpDevice = defineContract("look_up_device", {
  description: "What the device showing this code asks to do, for the learner to read before they let it in.",
  scope: "tutor:manage",
  input: Entered,
  output: WaitingDevice,
  errors: [Declared.UnknownDeviceCode],
  annotations: { title: "Look up a device", readOnly: true, idempotent: true },
  dependencies: [DeviceCodes],
  http: { method: "GET", path: "/api/devices/:userCode" }
})

export const approveDevice = defineContract("approve_device", {
  description:
    "Let the device showing this code in as the learner. One that asks to manage the account needs a recent sign-in.",
  scope: "tutor:manage",
  input: Entered,
  output: WaitingDevice,
  errors: [Declared.UnknownDeviceCode, Declared.StepUpRequired],
  annotations: { title: "Let a device in", readOnly: false, destructive: false, idempotent: true },
  dependencies: [DeviceCodes, RecentSignIn],
  http: { method: "POST", path: "/api/devices/:userCode/approve" }
})

const waiting = (userCode: string) =>
  Effect.flatMap(
    DeviceCodes.use((codes) => codes.find(userCode)),
    Option.match({
      onNone: () => Effect.fail(new UnknownDeviceCode({})),
      onSome: Effect.succeed<WaitingDevice>
    })
  )

export const Devices = Layer.mergeAll(
  lookUpDevice.layer(({ userCode }) => waiting(userCode)),
  approveDevice.layer(
    Effect.fnUntraced(function* ({ userCode }) {
      const device = yield* waiting(userCode)
      const approve = Effect.flatMap(
        DeviceCodes.use((codes) => codes.approve(userCode)),
        (approved) => (approved ? Effect.succeed(device) : Effect.fail(new UnknownDeviceCode({})))
      )
      return yield* device.scopes.includes("tutor:manage") ? afterSignIn("manage")(approve) : approve
    })
  )
)
