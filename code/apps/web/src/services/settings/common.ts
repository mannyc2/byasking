import { type SettingsHost } from "@tutor/client/settingsHost"
import { needsFreshSignIn } from "@tutor/core/client"
import { NavLink, Notice } from "@tutor/design-system/web"
import type { SignInSlot } from "@tutor/ui/account/web"
import { AsyncResult } from "effect/reactivity"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { Failure, Loading } from "../../pages/parts.ts"
import { AppRoute, type SettingsTab, signInHref } from "../../routes.ts"

/** A write that failed, in words. */
export const failedWords = (what: string) => `${what} didn't save. Try again.`

/** A page's own words for a change that failed, and a link to sign in again for the ones that need it. */
export const host: SettingsHost = {
  failed: (_, { said, what }) => said ?? failedWords(what ?? "That"),
  stale: needsFreshSignIn
}

/** Signing in again, to come back to `tab` and press the same button once more. */
export const signInAgain = (tab: SettingsTab) => signInHref(AppRoute.Settings.href({ search: { tab } }))

/**
 * Some writes need a sign-in from the last ten minutes, so someone else at this computer can't make them. `notice` says
 * so, and `action` is the way to one, in the place of the button that was pressed.
 */
export const freshSignIn = <M>(
  h: Html.H<M>,
  o: { readonly doing: string; readonly next: string; readonly tab: SettingsTab }
): SignInSlot<M> => ({
  notice: Notice(h, {
    text: `${o.doing} needs a sign-in from the last ten minutes.`,
    detail: `Sign in again, and you'll come back here to ${o.next}.`
  }),
  action: NavLink(h, { label: "Sign in again", href: signInAgain(o.tab), emphasis: "primary" })
    .key("sign-in")
    .attr("rel", "external")
})

/** A tab's read: loading, failed, or what it read. */
export const Loaded = <M, A, E>(
  h: Html.H<M>,
  result: AsyncResult.AsyncResult<A, E>,
  o: { readonly what: string; readonly tab: SettingsTab; readonly onRetry: M },
  ready: (value: A) => View.Content<M>
): View.Content<M> => {
  if (AsyncResult.isSuccess(result)) return ready(result.value)
  if (AsyncResult.isInitial(result)) return Loading(h, `Loading ${o.what}.`)
  return Failure(h, {
    cause: result.cause,
    what: o.what,
    returnTo: AppRoute.Settings.href({ search: { tab: o.tab } }),
    onRetry: o.onRetry,
    retrying: result.waiting
  })
}
