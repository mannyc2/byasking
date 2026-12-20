/** What every screen is made of: its header, and what stands in for something that's loading or didn't load. */
import type { OpenTui } from "@effect/ui-opentui"
import { NavLink, Row, Skeleton, Stack, Text } from "@tutor/design-system/tui"
import type { LoadFailure, PageHeaderOptions } from "@tutor/ui/logic"
import { EmptyState, ErrorState, Page } from "@tutor/ui/tui"
import { Cause, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { ApiFailed } from "../http.ts"
import { TuiRoute } from "../routes.ts"

/** A screen: its header, then what it shows. */
export const Screen = <M, R = never>(
  h: OpenTui.Tags<M>,
  header: PageHeaderOptions | string,
  content: OpenTui.NoTextInput<M, R>
) => Page(h, typeof header === "string" ? { title: header } : header, Stack(h, { gap: 6 }).children(content))

/** The status of the call that failed, or 0 when no answer came back. */
export const statusOf = (cause: Cause.Cause<unknown>) => {
  const error = Cause.squash(cause)
  return error instanceof ApiFailed ? error.status : 0
}

interface FailureOptions<M> {
  readonly cause: Cause.Cause<unknown>
  /** What didn't load, mid-sentence: "your courses". */
  readonly what: string
  readonly onRetry?: M
  readonly retrying?: boolean
  /** Where to go when it isn't there. The learner's courses, when not given. */
  readonly away?: { readonly label: string; readonly href: string }
}

/** What went wrong, and what to do about it. */
export const Failure = <M>(h: OpenTui.Tags<M>, { away, cause, onRetry, retrying = false, what }: FailureOptions<M>) => {
  const status = statusOf(cause)
  if (status === 401) {
    return Stack(h, { gap: 4 }).children(
      EmptyState<M>(h, { title: `Sign in to see ${what}`, body: "The tutor didn't accept this terminal's sign-in." }),
      Row(h).children(NavLink(h, { label: "Sign in", href: TuiRoute.Login.href(), emphasis: "primary", focused: true }))
    )
  }
  const kind: LoadFailure = status === 403 || status === 404 ? "missing" : "failed"
  return ErrorState(h, {
    cause: kind,
    what,
    retrying,
    ...(onRetry === undefined ? {} : { onRetry }),
    ...(kind === "missing" ? { link: away ?? { label: "Your courses", href: TuiRoute.Courses.href() } } : {})
  })
}

export const Loading = <M>(h: OpenTui.Tags<M>, what: string, lines = 3) =>
  Stack(h, { gap: 3 }).children(Text(h, { tone: "muted" }).children(what), Skeleton(h, { lines }))

/** A change that didn't go through, in words. */
export const Problem = <M>(h: OpenTui.Tags<M>, words: string | null) =>
  words !== null && Text(h).attr("role", "alert").children(words)

/** A failure with nothing to show past it: nothing came before it, or the sign-in ran out. */
export const isBroken = <A, E>(result: AsyncResult.AsyncResult<A, E>): result is AsyncResult.Failure<A, E> =>
  AsyncResult.isFailure(result) && (Option.isNone(result.previousSuccess) || statusOf(result.cause) === 401)
