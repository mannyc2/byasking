/**
 * The page an agent sends a learner to, to ask for access. It names the app by the host its address was
 * checked against, never by the name the app gives itself, since any app can call itself "Claude".
 */
import type { PressableOptions } from "@tutor/design-system/options"

/** What an agent can be let do, narrowest first. */
export const accessScopes = ["tutor:read", "tutor:write", "tutor:manage"] as const
export type AccessScope = (typeof accessScopes)[number]

/** Each scope in plain words, wherever access is shown. */
export const scopeWords: Record<AccessScope, string> = {
  "tutor:read": "See your courses and levels",
  "tutor:write": "Record checks and sessions",
  "tutor:manage": "Manage your account, delete courses and export data"
}

/** The scopes in plain words, narrowest first, each once. */
export const accessWords = (scopes: ReadonlyArray<AccessScope>): ReadonlyArray<string> =>
  accessScopes.filter((scope) => scopes.includes(scope)).map((scope) => scopeWords[scope])

/** `connect` lets an agent in. `stepUp` gives one that's already in the right to manage the account. */
export type ConsentRequest = "connect" | "stepUp"

export type ConsentState =
  | { readonly _tag: "Idle" }
  | { readonly _tag: "Approving" }
  | { readonly _tag: "Denied" }
  | { readonly _tag: "BadRequest"; readonly reason: string }

export interface ConsentScreenOptions<M> {
  readonly request: ConsentRequest
  readonly state: ConsentState
  /** The client_id: the https address of the app's metadata, so its host is checked by https itself. */
  readonly clientId: string
  /** Where the answer goes. */
  readonly redirectUri: string
  /** The app registered itself, so its client_id is only a number and nobody has checked who made it. */
  readonly registered?: boolean
  readonly scopes: ReadonlyArray<AccessScope>
  readonly onApprove: M
  readonly onDeny: M
}

/**
 * The host of an http or https address, as the browser goes to it: in lower case, with any port, and in
 * punycode, so a look-alike letter shows as `xn--` and not as the letter it imitates.
 */
export const hostOf = (address: string): string | undefined => {
  if (!URL.canParse(address)) return undefined
  const url = new URL(address)
  return url.protocol === "https:" || url.protocol === "http:" ? url.host : undefined
}

/** An address on this computer: a program the learner runs, which any other program on it could pretend to be. */
export const isLoopback = (address: string): boolean => {
  if (!URL.canParse(address)) return false
  const { hostname } = new URL(address)
  return hostname === "localhost" || hostname.endsWith(".localhost") || hostname === "127.0.0.1" || hostname === "[::1]"
}

export type ConsentWarning = "loopback" | "registered"

export const warningWords: Record<ConsentWarning, string> = {
  loopback: "It sends you back to a program on this computer. Approve only if you started one just now.",
  registered: "This app registered itself, so its name hasn't been checked. Approve only if you started connecting it."
}

export type ConsentView =
  | {
      readonly _tag: "Ready"
      /** The host its client_id was checked against. A self-registered app has none. */
      readonly clientHost: string | undefined
      readonly redirectHost: string
      readonly warnings: ReadonlyArray<ConsentWarning>
      readonly scopes: ReadonlyArray<string>
    }
  | { readonly _tag: "BadRequest"; readonly reason: string }

const bad = (reason: string): ConsentView => ({ _tag: "BadRequest", reason })

/** What the page can show. A request it can't trust shows only why, with nothing to approve. */
export const consentView = <M>(o: ConsentScreenOptions<M>): ConsentView => {
  if (o.state._tag === "BadRequest") return bad(o.state.reason)
  const registered = o.registered === true
  const clientHost = registered || !o.clientId.startsWith("https:") ? undefined : hostOf(o.clientId)
  if (!registered && clientHost === undefined) return bad("The app didn't give an https address for itself.")
  const redirectHost = hostOf(o.redirectUri)
  if (redirectHost === undefined) return bad("The app didn't say where to send you back.")
  const loopback = isLoopback(o.redirectUri)
  if (!loopback && !o.redirectUri.startsWith("https:")) {
    return bad("The app asked to send you back to an address that isn't secure.")
  }
  if (o.scopes.length === 0) return bad("The app didn't say what it wants to do.")
  const warnings: ReadonlyArray<ConsentWarning> = [
    ...(registered ? (["registered"] as const) : []),
    ...(loopback ? (["loopback"] as const) : [])
  ]
  return { _tag: "Ready", clientHost, redirectHost, warnings, scopes: accessWords(o.scopes) }
}

export const consentTitle = (request: ConsentRequest, clientHost: string | undefined): string => {
  const app = clientHost ?? "this app"
  return request === "connect" ? `Connect ${app} to your tutor?` : `Give ${app} more access?`
}

export const consentLead = (request: ConsentRequest): string =>
  request === "connect" ? "It will be able to:" : "It can do some things already. Now it asks to:"

/** The app's name where nobody checked it. */
export const uncheckedApp = "Not checked"

export const badRequestTitle = "This request can't go on"
export const badRequestNext = "Go back to the app, and start connecting it again."

export const deniedWords = "Nothing was shared. You can close this page."

export const consentActions = <M>(
  o: ConsentScreenOptions<M>
): { readonly deny: PressableOptions<M>; readonly approve: PressableOptions<M> } => {
  const busy = o.state._tag === "Approving"
  return {
    deny: { label: "Deny", disabled: busy, onPress: o.onDeny },
    approve: { label: busy ? "Approving" : "Approve", emphasis: "primary", disabled: busy, onPress: o.onApprove }
  }
}
