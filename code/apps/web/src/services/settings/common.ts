import { Text } from "@tutor/design-system/web"
import type { Cause } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { Failure, Loading, statusOf } from "../../pages/parts.ts"
import { AppRoute, type SettingsTab } from "../../routes.ts"
import { notThereYet } from "../http.ts"

/** The server doesn't have the route yet: Wave 3's lifecycle lane adds it. */
export const isNotThereYet = (cause: Cause.Cause<unknown>) => notThereYet(statusOf(cause))

/** Said in place of a tab whose route the server doesn't have yet. */
export const NotYet = <M>(h: Html.H<M>, what: string) =>
  Text(h, { tone: "quiet" }).attr("role", "status").children(`${what} can't be changed here yet.`)

/** A write that failed, in words. */
export const failedWords = (status: number, what: string) =>
  notThereYet(status) ? `${what} can't be changed here yet.` : `${what} didn't save. Try again.`

/** A tab's read: loading, failed, not on the server yet, or what it read. */
export const Loaded = <M, A, E>(
  h: Html.H<M>,
  result: AsyncResult.AsyncResult<A, E>,
  o: { readonly what: string; readonly tab: SettingsTab; readonly onRetry: M; readonly missing: string },
  ready: (value: A) => View.Content<M>
): View.Content<M> => {
  if (AsyncResult.isSuccess(result)) return ready(result.value)
  if (AsyncResult.isInitial(result)) return Loading(h, `Loading ${o.what}.`)
  if (isNotThereYet(result.cause)) return NotYet(h, o.missing)
  return Failure(h, {
    cause: result.cause,
    what: o.what,
    returnTo: AppRoute.Settings.href({ search: { tab: o.tab } }),
    onRetry: o.onRetry,
    retrying: result.waiting
  })
}
