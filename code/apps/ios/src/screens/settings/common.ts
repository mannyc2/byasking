/** What every settings section shares: its name and symbol, how a load ends, how a failed write reads, and signing in again. */
import type { SettingsHost } from "@tutor/client/settingsHost"
import type { Native } from "@effect/ui-native"
import { type ApiFailed, needsFreshSignIn } from "@tutor/core/client"
import { Notice, Pressable, Stack } from "@tutor/design-system/native"
import { AsyncResult } from "effect/reactivity"
import type { View } from "effect/ui"
import { IosRoute, type SettingsTab } from "../../routes.ts"
import { isOffline } from "../../services/api.ts"
import { Failure, Loading, SIGN_IN_WITH_CODE } from "../parts.ts"
import { DeviceSignIn } from "../signIn/DeviceSignIn.ts"
import { cannotManage } from "@tutor/client/api"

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
      { tab: "tokens", label: "Access tokens", symbol: "key.horizontal" },
      { tab: "key", label: "Anthropic key", symbol: "key.viewfinder" },
      { tab: "plan", label: "Plan and usage", symbol: "creditcard" }
    ]
  },
  {
    title: "Notifications and look",
    items: [
      { tab: "notifications", label: "Notifications", symbol: "bell.badge" },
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

/** The change needs a sign-in the phone doesn't have: a newer one, or one that may manage the account. */
export const needsNewSignIn = (error: ApiFailed) => needsFreshSignIn(error) || cannotManage(error)

/** How the phone words a change that failed. One its sign-in can't make starts with a code to sign in again. */
export const host: SettingsHost = {
  failed: (error, { said, what }) => {
    if (isOffline(error)) return "The tutor can't be reached. Check your connection and try again."
    if (cannotManage(error)) return `This phone's token can't change that. ${SIGN_IN_WITH_CODE}`
    return what === undefined ? (said ?? "That didn't save. Try again.") : `${what} didn't save. Try again.`
  },
  stale: needsNewSignIn
}

/** A code to sign in again with, in place of the section that needs it. It keeps what the learner typed. */
export const FreshSignIn = <M>(
  h: Native.H<M>,
  o: { readonly doing: string; readonly onSignedIn: M; readonly onCancel: M }
) =>
  Stack(h, { gap: 5 }).children(
    Notice(h, {
      text: `${o.doing} needs a sign-in from the last ten minutes.`,
      detail: "Sign this phone in again, and you'll come back here to finish."
    }),
    DeviceSignIn(h, { key: "fresh-sign-in", props: { renew: true }, onEmit: { SignedIn: () => o.onSignedIn } }),
    Pressable(h, { label: "Not now", emphasis: "bare", onPress: o.onCancel })
  )

export type LoadedOptions<M> = {
  /** What's loading, mid-sentence: "your tokens". */
  readonly what: string
  readonly tab: SettingsTab
  readonly onRetry: M
}

/** A section's read: loading, failed, or what it read. */
export const Loaded = <M, A, E, C extends View.Content<M, unknown>>(
  h: Native.Tags<M>,
  result: AsyncResult.AsyncResult<A, E>,
  o: LoadedOptions<M>,
  ready: (value: A) => C
) => {
  if (AsyncResult.isSuccess(result)) return ready(result.value)
  if (AsyncResult.isInitial(result)) return Loading(h, `Loading ${o.what}.`)
  return Failure(h, {
    cause: result.cause,
    what: o.what,
    onRetry: o.onRetry,
    retrying: result.waiting,
    away: { label: "Settings", href: IosRoute.Settings.href({ search: { tab: o.tab } }) }
  })
}
