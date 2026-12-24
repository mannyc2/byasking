/** Letting in a device without a browser: the code it shows, and the page you type it on. */
import { CODE_LENGTH, codeCharacters, type DeviceCodeOptions, type DeviceCodeState } from "@tutor/ui/account/logic"
import * as IosAccount from "@tutor/ui/account/native"
import { DeviceCode } from "@tutor/ui/account/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"

const codeStates: Record<string, DeviceCodeState> = {
  approved: { _tag: "Approved" },
  expired: { _tag: "Expired" }
}

const typedFor: Record<string, string> = { waiting: "WDJB", ready: "WDJBMJHT", refused: "WDJBMJHA" }

const deviceCode = (ctx: Ctx): DeviceCodeOptions<Sync> => {
  const key = ctx.key("device")
  const state = codeStates[ctx.state] ?? { _tag: "Waiting" }
  if (ctx.option("side", ["show", "enter"]) === "show") {
    return {
      key,
      state,
      side: "show",
      code: "WDJB-MJHT",
      address: "tutor.example/device",
      copied: ctx.state === "ready",
      onCopy: ctx.to("ready"),
      onRestart: ctx.to("waiting")
    }
  }
  return {
    key,
    state,
    side: "enter",
    typed: typedFor[ctx.state] ?? "WDJBMJHT",
    error: ctx.state === "refused" ? "That isn't a code we gave out. Check it against the other screen." : undefined,
    onType: (typed) => ctx.to(codeCharacters(typed).length === CODE_LENGTH ? "ready" : "waiting"),
    ...(ctx.state === "asking"
      ? {
          asks: {
            scopes: ["tutor:read", "tutor:write", "tutor:manage"],
            approving: false,
            onApprove: ctx.to("approved"),
            onDeny: ctx.to("waiting")
          }
        }
      : {}),
    onSubmit: ctx.to("asking")
  }
}

export const contAccountDeviceCodeExhibit = defineExhibit({
  id: "cont-account-device-code",
  title: "DeviceCode",
  group: "Screens",
  summary:
    "Signing in a device without a browser: it shows a short code, and you type the code on a device that has one.",
  code: ['DeviceCode(h, { key, state, side: "show", code, address, copied, onCopy, onRestart })'],
  variants: [axis("side", "Side", { show: "The device showing the code", enter: "The page you type it on" })],
  states: {
    waiting: ["Waiting", "The code is out. Where it's typed, half of it is in so far."],
    ready: ["Copied or typed", "Just copied, or typed in whole and ready to send."],
    refused: ["Refused", "Where it's typed: a code we never gave out."],
    asking: ["Asking", "Where it's typed: what the device wants to do, and Let it in."],
    approved: ["Approved", "Both sides say it worked."],
    expired: ["Expired", "A code lasts a few minutes. Asks for a new one."]
  },
  mcp: false,
  defaultViewport: "phone",
  ...drawn(DeviceCode<Sync>, IosAccount.DeviceCode, deviceCode)
})
