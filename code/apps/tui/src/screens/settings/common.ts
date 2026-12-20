/** What every settings tab does with a read that's loading or failed, and how it words a change that didn't go through. */
import type { OpenTui } from "@effect/ui-opentui"
import { Stack } from "@tutor/design-system/tui"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { ApiFailed } from "../../http.ts"
import { type SettingsTab, TuiRoute } from "../../routes.ts"
import { Failure, isBroken, Loading } from "../parts.ts"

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

interface Change {
  /** What was being changed, to start a sentence: "The key". */
  readonly what: string
  readonly tab: SettingsTab
  /** The website's address. */
  readonly site: AsyncResult.AsyncResult<string, unknown>
}

/** Why a change didn't go through. Some need a sign-in from the last few minutes, which only the website can ask for. */
export const failedWords = ({ status }: ApiFailed, { site, tab, what }: Change) => {
  if (status !== 403) return `${what} didn't save. Try again.`
  const place = Option.match(AsyncResult.value(site), {
    onNone: () => "the website's settings",
    onSome: (origin) => `${origin}/settings?tab=${tab}`
  })
  return `This needs a fresh sign-in in your browser, so it's done at ${place}`
}
