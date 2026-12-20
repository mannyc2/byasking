/** Where a sign-in link opens. It signs the learner in, or says plainly why it can't and what to do instead. */
import type { NavLinkOptions, PressableOptions } from "@tutor/design-system/options"
import { LINK_MINUTES } from "../check-email/check-email.logic.ts"

export type MagicLinkState =
  | { readonly _tag: "SigningIn" }
  | { readonly _tag: "Expired" }
  | { readonly _tag: "Used" }
  /** Asked for in another browser or on another device. It doesn't sign in here, so a forwarded link can't either. */
  | { readonly _tag: "OtherDevice" }

export interface MagicLinkLandingOptions<M> {
  readonly state: MagicLinkState
  /** The sign-in page, to ask for a new link. */
  readonly signInHref: string
  /** Sends a new link to the same address at once, where the page still knows it. */
  readonly onSendNew?: M | undefined
}

export const landingWords = (state: MagicLinkState): { readonly title: string; readonly body?: string } => {
  switch (state._tag) {
    case "SigningIn":
      return { title: "Signing you in" }
    case "Expired":
      return {
        title: "This link has expired",
        body: `Links work for ${LINK_MINUTES} minutes. Ask for a new one, and open it soon after it comes.`
      }
    case "Used":
      return {
        title: "This link was used already",
        body: "Each link signs in once. Ask for a new one to sign in again."
      }
    case "OtherDevice":
      return {
        title: "Open the link where you asked for it",
        body: "It was asked for in another browser or on another device. To sign in here, ask for a new link here."
      }
  }
}

/** The way on: a new link at once when the page can send one, and the sign-in page otherwise. */
export const landingAction = <M>(
  o: MagicLinkLandingOptions<M>
):
  | { readonly _tag: "Press"; readonly press: PressableOptions<M> }
  | { readonly _tag: "Link"; readonly link: NavLinkOptions }
  | undefined => {
  if (o.state._tag === "SigningIn") return undefined
  if (o.state._tag === "Expired" && o.onSendNew !== undefined) {
    return { _tag: "Press", press: { label: "Send a new link", emphasis: "primary", onPress: o.onSendNew } }
  }
  return { _tag: "Link", link: { label: "Ask for a new link", href: o.signInHref, emphasis: "primary" } }
}
