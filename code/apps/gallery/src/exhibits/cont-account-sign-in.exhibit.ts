/** Signing in without a password: the form, the page after it, and the page the link opens. */
import type { CheckEmailState, MagicLinkState, SignInState } from "@tutor/ui/account/logic"
import * as IosAccount from "@tutor/ui/account/native"
import { CheckEmail, MagicLinkLanding, SignInForm } from "@tutor/ui/account/web"
import { axis, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"
import { EMAIL, inTime, now } from "./samples.ts"

const signInStates: Record<string, SignInState> = {
  idle: { _tag: "Idle" },
  typing: { _tag: "Idle" },
  sending: { _tag: "Sending" },
  sent: { _tag: "Sent" },
  failed: { _tag: "Failed", message: "That address can't get mail. Check it and try again." },
  limited: { _tag: "Limited", retryAt: inTime({ minutes: 4 }) }
}

export const contAccountSignInExhibit = defineExhibit({
  id: "cont-account-sign-in",
  title: "SignInForm",
  group: "Screens",
  summary: "An email address and one button. The link that comes back signs you in, so there is no password to forget.",
  code: ["SignInForm(h, { key, form, state, email, now, links, onType, onSubmit })"],
  variants: [axis("form", "Form", { page: "The sign-in page", inline: "Field and button" })],
  states: {
    idle: ["Empty", "The button waits for an address."],
    typing: ["Typed", "An address that looks whole, so the button can send."],
    sending: ["Sending", "The field rests while the link goes out."],
    sent: ["Sent", "Says to look in the inbox."],
    failed: ["Failed", "What went wrong, under the field."],
    limited: ["Too many", "When another link can be asked for."]
  },
  mcp: false,
  defaultViewport: "phone",
  ...drawn(SignInForm<Sync>, IosAccount.SignInForm, (ctx) => ({
    key: ctx.key("sign-in"),
    form: ctx.option("form", ["page", "inline"]),
    state: signInStates[ctx.state] ?? { _tag: "Idle" },
    email: ctx.state === "idle" ? "" : EMAIL,
    now,
    links: { terms: "#terms", privacy: "#privacy" },
    onType: (email) => ctx.to(email.trim() === "" ? "idle" : "typing"),
    onSubmit: ctx.to("sending")
  }))
})

const checkStates: Record<string, CheckEmailState> = {
  waiting: { _tag: "Waiting" },
  resent: { _tag: "Resent" },
  later: { _tag: "ResendLater", until: inTime({ minutes: 1 }) }
}

export const contAccountCheckEmailExhibit = defineExhibit({
  id: "cont-account-check-email",
  title: "CheckEmail",
  group: "Screens",
  summary: "Where the link went, how long it works, and what to do if it doesn't come.",
  code: ["CheckEmail(h, { email, state, now, onResend, onChangeEmail })"],
  states: {
    waiting: ["Waiting", "Sending again rests for a moment, so a slow mail isn't doubled."],
    resent: ["Sent again", "The newer link is the one that works."],
    later: ["Too soon", "When another can go."]
  },
  mcp: false,
  defaultViewport: "phone",
  ...drawn(CheckEmail<Sync>, IosAccount.CheckEmail, (ctx) => ({
    email: EMAIL,
    state: checkStates[ctx.state] ?? { _tag: "Waiting" },
    now,
    onResend: ctx.to("resent"),
    onChangeEmail: ctx.to("waiting")
  }))
})

const landingStates: Record<string, MagicLinkState> = {
  signing: { _tag: "SigningIn" },
  expired: { _tag: "Expired" },
  used: { _tag: "Used" },
  other: { _tag: "OtherDevice" }
}

export const contAccountMagicLinkExhibit = defineExhibit({
  id: "cont-account-magic-link",
  title: "MagicLinkLanding",
  group: "Screens",
  summary:
    "The page a sign-in link opens. When the link can't sign in, it says why in plain words and offers a new one.",
  code: ["MagicLinkLanding(h, { state, signInHref, onSendNew })"],
  variants: [axis("known", "Address", { known: "The page knows it", unknown: "Asked for again" })],
  states: {
    signing: ["Signing in", "A moment's wait while the link is checked."],
    expired: ["Expired", "Links work for ten minutes."],
    used: ["Used", "Each link works once."],
    other: ["Another device", "Opened somewhere other than where it was asked for."]
  },
  mcp: false,
  defaultViewport: "phone",
  ...drawn(MagicLinkLanding<Sync>, IosAccount.MagicLinkLanding, (ctx) => ({
    state: landingStates[ctx.state] ?? { _tag: "SigningIn" },
    signInHref: "#sign-in",
    onSendNew: ctx.option("known", ["known", "unknown"]) === "known" ? ctx.to("signing") : undefined
  }))
})
