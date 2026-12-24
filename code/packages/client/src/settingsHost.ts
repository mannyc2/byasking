/** What every settings section takes from its host: how a failed change is worded, and when to sign in again. */
import type { ApiFailed } from "@tutor/core/client"
import { Schema } from "effect"

/** The website's settings tabs. A host that can't make a change sends the learner to one. */
export type WebTab = "profile" | "connections" | "billing" | "notifications" | "data"

export interface Failing {
  readonly tab: WebTab
  /** What was being changed, to start a sentence: "The key". */
  readonly what?: string
  /** The whole sentence, where "didn't save" would say less than it could. */
  readonly said?: string
  /** The website's address, on a host that isn't it. */
  readonly site?: string | undefined
}

/** How a host words a change that failed, and which failures a fresh sign-in on the spot puts right. */
export interface SettingsHost {
  readonly failed: (error: ApiFailed, about: Failing) => string
  readonly stale: (error: ApiFailed) => boolean
}

/** The website's address, on a host that isn't it. */
const site = Schema.optional(Schema.String)
export const siteProps = Schema.Struct({ site })
export const settingsProps = Schema.Struct({ now: Schema.DateTimeZoned, site })

/** How far revoking one has got. */
export const Revoking = {
  confirming: Schema.NullOr(Schema.String),
  revoking: Schema.Array(Schema.String),
  revoked: Schema.Array(Schema.String),
  error: Schema.NullOr(Schema.String)
}
export const notRevoking = { confirming: null, revoking: [], revoked: [], error: null }
type Revokes = Pick<Schema.Struct.Type<typeof Revoking>, "revoked" | "revoking">

const without = (keys: ReadonlyArray<string>, key: string) => keys.filter((it) => it !== key)

/** It's gone, and its dialog with it. */
export const wasRevoked = (model: Revokes, { key }: { readonly key: string }) => ({
  confirming: null,
  revoking: without(model.revoking, key),
  revoked: [...model.revoked, key]
})

/** It's still there, and why. Any other that's on its way still is. */
export const wasNotRevoked = (model: Revokes, { error, key }: { readonly error: string; readonly key: string }) => ({
  revoking: without(model.revoking, key),
  error
})

export const revokeState = ({ revoked, revoking }: Revokes, key: string) =>
  revoked.includes(key) ? "Revoked" : revoking.includes(key) ? "Revoking" : "Active"
