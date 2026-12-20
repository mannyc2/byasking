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
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"
import { axis, surfaces, to, variantOf } from "./cont-account-shared.exhibit.ts"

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

const consent = <M>(ctx: RenderContext<M>): ConsentScreenOptions<M> => {
  const request = variantOf(ctx, "request", ["connect", "stepUp"], "connect")
  const scopes: ReadonlyArray<AccessScope> = request === "connect" ? ["tutor:read", "tutor:write"] : ["tutor:manage"]
  return {
    ...apps[variantOf(ctx, "app", ["checked", "loopback", "registered"], "checked")],
    request,
    state: consentStates[ctx.state] ?? { _tag: "Idle" },
    scopes,
    onApprove: to(ctx, "approving"),
    onDeny: to(ctx, "denied")
  }
}

export const contAccountConsentExhibit = defineExhibit({
  id: "cont-account-consent",
  title: "ConsentScreen",
  group: "Screens",
  kind: "screen",
  summary:
    "Which app is asking, checked by its address and never by the name it gives, where it sends you back, and what it could do, in plain words.",
  code: ["ConsentScreen(h, { request, state, clientId, redirectUri, registered, scopes, onApprove, onDeny })"],
  variants: [
    axis("request", "Asks to", [
      ["connect", "Connect"],
      ["stepUp", "Do more"]
    ]),
    axis("app", "App", [
      ["checked", "Checked by its address"],
      ["loopback", "Sends back to this computer"],
      ["registered", "Registered itself"]
    ])
  ],
  states: [
    { id: "idle", label: "Asking", description: "Deny and Approve, with Approve the one to press." },
    { id: "approving", label: "Approving", description: "Both buttons rest while the app is let in." },
    { id: "denied", label: "Denied", description: "Says nothing was shared." },
    { id: "bad", label: "Can't go on", description: "A request it can't trust shows why, and nothing to approve." }
  ],
  surfaces,
  defaultViewport: "phone",
  renderWeb: (h, ctx) => ConsentScreen(h, consent(ctx)),
  renderNative: (h, ctx) => IosAccount.ConsentScreen(h, consent(ctx))
})

const codeStates: Record<string, DeviceCodeState> = {
  approved: { _tag: "Approved" },
  expired: { _tag: "Expired" }
}

const typedFor: Record<string, string> = { waiting: "WDJB", ready: "WDJBMJHT", refused: "WDJBMJHA" }

const deviceCode = <M>(ctx: RenderContext<M>): DeviceCodeOptions<M> => {
  const key = `device:${ctx.instance}`
  const state = codeStates[ctx.state] ?? { _tag: "Waiting" }
  if (variantOf(ctx, "side", ["show", "enter"], "show") === "show") {
    return {
      key,
      state,
      side: "show",
      code: "WDJB-MJHT",
      address: "tutor.example/device",
      copied: ctx.state === "ready",
      onCopy: to(ctx, "ready"),
      onRestart: to(ctx, "waiting")
    }
  }
  return {
    key,
    state,
    side: "enter",
    typed: typedFor[ctx.state] ?? "WDJBMJHT",
    error: ctx.state === "refused" ? "That isn't a code we gave out. Check it against the other screen." : undefined,
    onType: (typed) => to(ctx, codeCharacters(typed).length === CODE_LENGTH ? "ready" : "waiting"),
    onSubmit: to(ctx, "approved")
  }
}

export const contAccountDeviceCodeExhibit = defineExhibit({
  id: "cont-account-device-code",
  title: "DeviceCode",
  group: "Screens",
  kind: "screen",
  summary:
    "Signing in a device without a browser: it shows a short code, and you type the code on a device that has one.",
  code: ['DeviceCode(h, { key, state, side: "show", code, address, copied, onCopy, onRestart })'],
  variants: [
    axis("side", "Side", [
      ["show", "The device showing the code"],
      ["enter", "The page you type it on"]
    ])
  ],
  states: [
    { id: "waiting", label: "Waiting", description: "The code is out. Where it's typed, half of it is in so far." },
    { id: "ready", label: "Copied or typed", description: "Just copied, or typed in whole and ready to send." },
    { id: "refused", label: "Refused", description: "Where it's typed: a code we never gave out." },
    { id: "approved", label: "Approved", description: "Both sides say it worked." },
    { id: "expired", label: "Expired", description: "A code lasts a few minutes. Asks for a new one." }
  ],
  surfaces,
  defaultViewport: "phone",
  renderWeb: (h, ctx) => DeviceCode(h, deviceCode(ctx)),
  renderNative: (h, ctx) => IosAccount.DeviceCode(h, deviceCode(ctx))
})
