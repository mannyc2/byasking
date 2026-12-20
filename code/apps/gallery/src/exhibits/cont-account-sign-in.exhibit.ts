/** Signing in without a password: the form, the page after it, and the page the link opens. */
import type {
  CheckEmailOptions,
  CheckEmailState,
  MagicLinkLandingOptions,
  MagicLinkState,
  SignInFormOptions,
  SignInState
} from "@tutor/ui/account/logic"
import * as IosAccount from "@tutor/ui/account/native"
import { CheckEmail, MagicLinkLanding, SignInForm } from "@tutor/ui/account/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"
import { axis, EMAIL, surfaces, to, variantOf } from "./cont-account-shared.exhibit.ts"
import { inTime, now } from "./samples.ts"

const signInStates: Record<string, SignInState> = {
  idle: { _tag: "Idle" },
  typing: { _tag: "Idle" },
  sending: { _tag: "Sending" },
  sent: { _tag: "Sent" },
  failed: { _tag: "Failed", message: "That address can't get mail. Check it and try again." },
  limited: { _tag: "Limited", retryAt: inTime({ minutes: 4 }) }
}

const signIn = <M>(ctx: RenderContext<M>): SignInFormOptions<M> => ({
  key: `sign-in:${ctx.instance}`,
  form: variantOf(ctx, "form", ["page", "inline"], "page"),
  state: signInStates[ctx.state] ?? { _tag: "Idle" },
  email: ctx.state === "idle" ? "" : EMAIL,
  now,
  links: { terms: "#terms", privacy: "#privacy" },
  onType: (email) => to(ctx, email.trim() === "" ? "idle" : "typing"),
  onSubmit: to(ctx, "sending")
})

export const contAccountSignInExhibit = defineExhibit({
  id: "cont-account-sign-in",
  title: "SignInForm",
  group: "Screens",
  kind: "screen",
  summary: "An email address and one button. The link that comes back signs you in, so there is no password to forget.",
  code: ["SignInForm(h, { key, form, state, email, now, links, onType, onSubmit })"],
  variants: [
    axis("form", "Form", [
      ["page", "The sign-in page"],
      ["inline", "Field and button"]
    ])
  ],
  states: [
    { id: "idle", label: "Empty", description: "The button waits for an address." },
    { id: "typing", label: "Typed", description: "An address that looks whole, so the button can send." },
    { id: "sending", label: "Sending", description: "The field rests while the link goes out." },
    { id: "sent", label: "Sent", description: "Says to look in the inbox." },
    { id: "failed", label: "Failed", description: "What went wrong, under the field." },
    { id: "limited", label: "Too many", description: "When another link can be asked for." }
  ],
  surfaces,
  defaultViewport: "phone",
  renderWeb: (h, ctx) => SignInForm(h, signIn(ctx)),
  renderNative: (h, ctx) => IosAccount.SignInForm(h, signIn(ctx))
})

const checkStates: Record<string, CheckEmailState> = {
  waiting: { _tag: "Waiting" },
  resent: { _tag: "Resent" },
  later: { _tag: "ResendLater", until: inTime({ minutes: 1 }) }
}

const checkEmail = <M>(ctx: RenderContext<M>): CheckEmailOptions<M> => ({
  email: EMAIL,
  state: checkStates[ctx.state] ?? { _tag: "Waiting" },
  now,
  onResend: to(ctx, "resent"),
  onChangeEmail: to(ctx, "waiting")
})

export const contAccountCheckEmailExhibit = defineExhibit({
  id: "cont-account-check-email",
  title: "CheckEmail",
  group: "Screens",
  kind: "screen",
  summary: "Where the link went, how long it works, and what to do if it doesn't come.",
  code: ["CheckEmail(h, { email, state, now, onResend, onChangeEmail })"],
  variants: [],
  states: [
    { id: "waiting", label: "Waiting", description: "Sending again rests for a moment, so a slow mail isn't doubled." },
    { id: "resent", label: "Sent again", description: "The newer link is the one that works." },
    { id: "later", label: "Too soon", description: "When another can go." }
  ],
  surfaces,
  defaultViewport: "phone",
  renderWeb: (h, ctx) => CheckEmail(h, checkEmail(ctx)),
  renderNative: (h, ctx) => IosAccount.CheckEmail(h, checkEmail(ctx))
})

const landingStates: Record<string, MagicLinkState> = {
  signing: { _tag: "SigningIn" },
  expired: { _tag: "Expired" },
  used: { _tag: "Used" },
  other: { _tag: "OtherDevice" }
}

const landing = <M>(ctx: RenderContext<M>): MagicLinkLandingOptions<M> => ({
  state: landingStates[ctx.state] ?? { _tag: "SigningIn" },
  signInHref: "#sign-in",
  onSendNew: variantOf(ctx, "known", ["known", "unknown"], "known") === "known" ? to(ctx, "signing") : undefined
})

export const contAccountMagicLinkExhibit = defineExhibit({
  id: "cont-account-magic-link",
  title: "MagicLinkLanding",
  group: "Screens",
  kind: "screen",
  summary:
    "The page a sign-in link opens. When the link can't sign in, it says why in plain words and offers a new one.",
  code: ["MagicLinkLanding(h, { state, signInHref, onSendNew })"],
  variants: [
    axis("known", "Address", [
      ["known", "The page knows it"],
      ["unknown", "Asked for again"]
    ])
  ],
  states: [
    { id: "signing", label: "Signing in", description: "A moment's wait while the link is checked." },
    { id: "expired", label: "Expired", description: "Links work for ten minutes." },
    { id: "used", label: "Used", description: "Each link works once." },
    { id: "other", label: "Another device", description: "Opened somewhere other than where it was asked for." }
  ],
  surfaces,
  defaultViewport: "phone",
  renderWeb: (h, ctx) => MagicLinkLanding(h, landing(ctx)),
  renderNative: (h, ctx) => IosAccount.MagicLinkLanding(h, landing(ctx))
})
