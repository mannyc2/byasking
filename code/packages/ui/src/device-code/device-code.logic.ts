/**
 * Signing in a device with no browser of its own, such as a terminal. One side shows a short code and where to
 * go; the other, signed in already, types it. The page asks the server and sets the state.
 */
import type { CodeFieldOptions, CommandOptions, PressableOptions } from "@tutor/design-system/options"
import { type AccessScope, accessWords } from "../consent-screen/consent-screen.logic.ts"

export type DeviceCodeState =
  | { readonly _tag: "Waiting" }
  | { readonly _tag: "Approved" }
  | { readonly _tag: "Expired" }

/** What the device that needs signing in shows. */
export interface DeviceCodeShow<M> {
  readonly side: "show"
  /** As the server gives it: "WDJB-MJHT". */
  readonly code: string
  /** Where to type it, as short as it can be said: "tutor.example/device". */
  readonly address: string
  /** True for a moment after a copy. */
  readonly copied: boolean
  readonly onCopy: M
  /** Asks for a new code once this one has expired. */
  readonly onRestart: M
}

/** What the signed-in browser shows, to type the code into. */
export interface DeviceCodeEnter<M> {
  readonly side: "enter"
  /** What's typed so far, in capitals, without the dash. */
  readonly typed: string
  /** Why the code was refused, other than its having expired. */
  readonly error?: string | undefined
  /** What the device asked for, once its code is found. The learner reads it before letting the device in. */
  readonly asks?: DeviceAsks<M> | undefined
  readonly onType: (typed: string) => M
  readonly onSubmit: M
}

export interface DeviceAsks<M> {
  readonly scopes: ReadonlyArray<AccessScope>
  /** While the server lets it in. */
  readonly approving: boolean
  readonly onApprove: M
  readonly onDeny: M
}

export type DeviceCodeOptions<M> = (DeviceCodeShow<M> | DeviceCodeEnter<M>) & {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly state: DeviceCodeState
}

/** Letters and digits in a code, without the dash that makes it easy to read. */
export const CODE_LENGTH = 8

export const codeCharacters = (code: string): string => code.replace(/[^0-9A-Za-z]/g, "").toUpperCase()

export const deviceCodeWords = <M>(
  o: DeviceCodeOptions<M>
): { readonly title: string; readonly body: string; readonly status: string } => {
  if (o.side === "show") {
    switch (o.state._tag) {
      case "Waiting":
        return {
          title: "Sign in on another device",
          body: `On a phone or computer where you're signed in, go to ${o.address} and type this code.`,
          status: "Waiting for you to type the code"
        }
      case "Approved":
        return { title: "You're signed in", body: "This device can use the tutor now.", status: "Signed in" }
      case "Expired":
        return {
          title: "The code has expired",
          body: "Get a new one, and type it soon after.",
          status: "The code expired"
        }
    }
  }
  switch (o.state._tag) {
    case "Waiting":
      if (o.asks !== undefined) {
        const title = "Let this device in?"
        return { title, body: "Only if you started signing it in just now.", status: title }
      }
      return { title: "Sign in a device", body: "Type the code the other device shows.", status: "" }
    case "Approved":
      return {
        title: "The other device is signed in",
        body: "You can close this page and go back to it.",
        status: "The other device is signed in"
      }
    case "Expired":
      return {
        title: "That code has expired",
        body: "Ask the other device for a new code, and type that one here.",
        status: "That code has expired"
      }
  }
}

export const showParts = <M>(
  o: DeviceCodeShow<M> & { readonly state: DeviceCodeState }
): { readonly command: CommandOptions<M>; readonly restart: PressableOptions<M> } => ({
  command: { label: "Your code", command: o.code, copied: o.copied, onCopy: o.onCopy },
  restart: { label: "Get a new code", emphasis: "primary", onPress: o.onRestart }
})

export const enterParts = <M>(
  o: DeviceCodeEnter<M> & { readonly key: string; readonly state: DeviceCodeState }
): { readonly field: CodeFieldOptions<M>; readonly submit: PressableOptions<M> } => {
  const typed = codeCharacters(o.typed)
  return {
    field: {
      key: `${o.key}:code`,
      label: "Code",
      value: typed,
      length: CODE_LENGTH,
      error: o.state._tag === "Expired" ? "That code has expired. Ask for a new one." : o.error,
      onUpdate: (value) => o.onType(codeCharacters(value))
    },
    submit: {
      label: "Continue",
      emphasis: "primary",
      disabled: typed.length !== CODE_LENGTH,
      onPress: o.onSubmit
    }
  }
}

/** What letting the device in would let it do, and the two answers. */
export const askParts = <M>(
  o: DeviceAsks<M>
): {
  readonly lead: string
  readonly items: ReadonlyArray<string>
  readonly deny: PressableOptions<M>
  readonly approve: PressableOptions<M>
} => ({
  lead: "It will be able to:",
  items: accessWords(o.scopes),
  deny: { label: "Not now", size: "large", disabled: o.approving, onPress: o.onDeny },
  approve: {
    label: o.approving ? "Letting it in" : "Let it in",
    emphasis: "primary",
    size: "large",
    disabled: o.approving,
    onPress: o.onApprove
  }
})
