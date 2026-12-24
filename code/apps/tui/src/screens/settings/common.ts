/** What every settings tab does with a read that's loading or failed, and how it words a change that didn't go through. */
import type { OpenTui } from "@effect/ui-opentui"
import { Stack } from "@tutor/design-system/tui"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { SettingsHost } from "@tutor/client/settingsHost"
import { needsFreshSignIn } from "@tutor/core/client"
import { type SettingsTab, TuiRoute } from "../../routes.ts"
import { isBroken } from "@tutor/client/failures"
import { Failure, Loading } from "../parts.ts"
import { cannotManage } from "@tutor/client/api"

/** A tab's read: loading, failed, or what it read. */
export const Loaded = <M, A, E, R = never>(
  h: OpenTui.Tags<M>,
  result: AsyncResult.AsyncResult<A, E>,
  o: { readonly what: string; readonly onRetry: M },
  ready: (value: A) => OpenTui.NoTextInput<M, R>
) => {
  const read = AsyncResult.value(result)
  return Stack(h).children(
    isBroken(result)
      ? Failure(h, {
          cause: result.cause,
          what: o.what,
          onRetry: o.onRetry,
          retrying: result.waiting,
          away: { label: "Today", href: TuiRoute.Today.href() }
        })
      : Option.isNone(read)
        ? Loading(h, `Loading ${o.what}.`)
        : ready(read.value)
  )
}

/** The website's own tab for each: it keeps agents, tokens and the key on one, and exporting and deleting on another. */
const webTabs: Record<SettingsTab, string> = {
  profile: "profile",
  agents: "connections",
  tokens: "connections",
  key: "connections",
  plan: "billing",
  notifications: "notifications",
  appearance: "appearance",
  export: "data",
  delete: "data"
}
export const webSettings = (tab: SettingsTab) => `/settings?tab=${webTabs[tab]}`

/**
 * How the terminal words a change that failed. Some need a sign-in from the last few minutes, which only the website
 * can ask for.
 */
export const host: SettingsHost = {
  failed: (error, { said, site, tab, what }) => {
    const fresh = needsFreshSignIn(error)
    if (!fresh && !cannotManage(error)) {
      return what === undefined ? (said ?? "That didn't save. Try again.") : `${what} didn't save. Try again.`
    }
    const place = site === undefined ? "the website's settings" : `${site}/settings?tab=${tab}`
    return fresh
      ? `This needs a fresh sign-in in your browser, so it's done at ${place}`
      : `This terminal's sign-in can't change it, so it's done at ${place}`
  },
  stale: () => false
}
