/** What every settings section shares: its name and symbol, how a load ends, and how a failed write reads. */
import type { Native } from "@effect/ui-native"
import { Text } from "@tutor/design-system/native"
import type { Cause } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { View } from "effect/ui"
import { IosRoute, type SettingsTab } from "../../routes.ts"
import { notThereYet } from "../../services/api.ts"
import { Failure, Loading, statusOf } from "../parts.ts"

export type SectionItem = {
  readonly tab: SettingsTab
  readonly label: string
  /** The SF Symbol on its row. */
  readonly symbol: string
}

/** The sections in the order the list groups them. Only a dialog's own confirm is ever in the danger colour (decision 16). */
export const GROUPS: ReadonlyArray<{ readonly title: string; readonly items: ReadonlyArray<SectionItem> }> = [
  {
    title: "Account",
    items: [
      { tab: "profile", label: "Profile", symbol: "person.crop.circle" },
      { tab: "agents", label: "Connected agents", symbol: "link" },
      { tab: "tokens", label: "Tokens", symbol: "key.horizontal" },
      { tab: "key", label: "Tutor key", symbol: "key.viewfinder" },
      { tab: "plan", label: "Plan and usage", symbol: "creditcard" }
    ]
  },
  {
    title: "Reminders and look",
    items: [
      { tab: "nudges", label: "Nudges", symbol: "bell.badge" },
      { tab: "appearance", label: "Appearance", symbol: "circle.lefthalf.filled" }
    ]
  },
  {
    title: "Your data",
    items: [
      { tab: "export", label: "Export your data", symbol: "square.and.arrow.up" },
      { tab: "delete", label: "Delete your account", symbol: "trash" }
    ]
  }
]

export const titleOf = (tab: SettingsTab): string =>
  GROUPS.flatMap(({ items }) => items).find((item) => item.tab === tab)?.label ?? "Settings"

/** The server doesn't have the route yet: another lane adds it. */
export const isNotThereYet = (cause: Cause.Cause<unknown>) => notThereYet(statusOf(cause))

/** Said in place of a section whose route the server doesn't have yet. */
export const NotYet = <M>(h: Native.Tags<M>, what: string) =>
  Text(h, { tone: "quiet" }).prop("role", "status").children(`${what} can't be changed here yet.`)

/** A sign-in older than a few minutes isn't enough for this: the server asks for a fresh one. */
export const needsFreshSignIn = (status: number) => status === 403

/** A write that failed, in words the learner can act on. */
export const failedWords = (status: number, what: string): string => {
  if (status === 0) return "The tutor can't be reached. Check your connection and try again."
  if (needsFreshSignIn(status)) return "This needs a recent sign-in. Sign out, sign in again, then try once more."
  return notThereYet(status) ? `${what} can't be changed here yet.` : `${what} didn't save. Try again.`
}

export type LoadedOptions<M> = {
  /** What's loading, mid-sentence: "your tokens". */
  readonly what: string
  readonly tab: SettingsTab
  readonly onRetry: M
  /** What can't be changed here yet, at the start of a sentence: "Tokens". */
  readonly missing: string
}

/** A section's read: loading, failed, not on the server yet, or what it read. */
export const Loaded = <M, A, E, C extends View.Content<M, unknown>>(
  h: Native.Tags<M>,
  result: AsyncResult.AsyncResult<A, E>,
  o: LoadedOptions<M>,
  ready: (value: A) => C
) => {
  if (AsyncResult.isSuccess(result)) return ready(result.value)
  if (AsyncResult.isInitial(result)) return Loading(h, `Loading ${o.what}.`)
  if (isNotThereYet(result.cause)) return NotYet(h, o.missing)
  return Failure(h, {
    cause: result.cause,
    what: o.what,
    onRetry: o.onRetry,
    retrying: result.waiting,
    away: { label: "Settings", href: IosRoute.Settings.href({ search: { tab: o.tab } }) }
  })
}
