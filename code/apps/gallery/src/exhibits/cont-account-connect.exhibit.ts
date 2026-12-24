/** Letting an app in: the consent page an agent sends you to, and the code a device without a browser shows. */
import {
  type AccessScope,
  CODE_LENGTH,
  codeCharacters,
  type ConsentScreenOptions,
  type ConsentState,
  type DeviceCodeOptions,
  type DeviceCodeState
} from "@tutor/ui/account/logic"
import * as IosAccount from "@tutor/ui/account/native"
import { ConsentScreen, DeviceCode } from "@tutor/ui/account/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"

const consentStates: Record<string, ConsentState> = {
  idle: { _tag: "Idle" },
  approving: { _tag: "Approving" },
  denied: { _tag: "Denied" },
  bad: { _tag: "BadRequest", reason: "The app asked for something this tutor can't give." }
}

/** Who is asking, as the request names them. Only the https client_id says who the app is. */
const apps = {
  checked: { clientId: "https://notes.example/oauth/client.json", redirectUri: "https://notes.example/callback" },
  loopback: { clientId: "https://cli.example/oauth/client.json", redirectUri: "http://127.0.0.1:33418/callback" },
  registered: { clientId: "dcr_4b1e9c", redirectUri: "https://helper.example/done", registered: true }
} as const

const consent = (ctx: Ctx): ConsentScreenOptions<Sync> => {
  const request = ctx.option("request", ["connect", "stepUp"])
  const scopes: ReadonlyArray<AccessScope> = request === "connect" ? ["tutor:read", "tutor:write"] : ["tutor:manage"]
  return {
    ...apps[ctx.option("app", ["checked", "loopback", "registered"])],
    request,
    state: consentStates[ctx.state] ?? { _tag: "Idle" },
    scopes,
    onApprove: ctx.to("approving"),
    onDeny: ctx.to("denied")
  }
}

export const contAccountConsentExhibit = defineExhibit({
  id: "cont-account-consent",
  title: "ConsentScreen",
  group: "Screens",
  summary:
    "Which app is asking, checked by its address and never by the name it gives, where it sends you back, and what it could do, in plain words.",
  code: ["ConsentScreen(h, { request, state, clientId, redirectUri, registered, scopes, onApprove, onDeny })"],
  variants: [
    axis("request", "Asks to", { connect: "Connect", stepUp: "Do more" }),
    axis("app", "App", {
      checked: "Checked by its address",
      loopback: "Sends back to this computer",
      registered: "Registered itself"
    })
  ],
  states: {
    idle: ["Asking", "Deny and Approve, with Approve the one to press."],
    approving: ["Approving", "Both buttons rest while the app is let in."],
    denied: ["Denied", "Says nothing was shared."],
    bad: ["Can't go on", "A request it can't trust shows why, and nothing to approve."]
  },
  mcp: false,
  defaultViewport: "phone",
  ...drawn(ConsentScreen<Sync>, IosAccount.ConsentScreen, consent)
})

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
