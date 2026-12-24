import { Heading, NavLink, Skeleton, Stack, stack, Text } from "@tutor/design-system/web"
import type { LoadFailure, PageHeaderOptions } from "@tutor/ui/logic"
import { ErrorState, PageHeader } from "@tutor/ui/web"
import { statusOf } from "@tutor/client/failures"
import type { Cause } from "effect"
import type { HttpClient } from "effect/http"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { AppRoute, signInHref } from "../routes.ts"

/** A page: its header, then what it shows. `actions` holds the page's one primary button, when it has one. */
export const Screen =
  <M>(h: Html.H<M>, header: PageHeaderOptions | string, actions?: View.Content<M, never>) =>
  <R = never>(...children: View.Children<M, R>) =>
    stack(h.section, { gap: 8 }).children(
      PageHeader(h, typeof header === "string" ? { title: header } : header, actions),
      ...children
    )

/**
 * Sign-in is a page of the API Worker, so the link leaves the app. `rel="external"` makes it a full page load; the
 * router would otherwise take `/sign-in` for one of the app's own pages.
 */
export const SignInLink = <M>(h: Html.H<M>, returnTo: string) =>
  NavLink(h, { label: "Sign in", href: signInHref(returnTo) }).attr("rel", "external")

/**
 * SAFETY: a part with reads and writes of its own does them through the app's HttpClient, which main.ts provides at the
 * root for every page. The design system's Tabs takes a panel that needs nothing, so the requirement is dropped here and
 * met by the root.
 */
export const rootServed = <M>(content: View.Content<M, HttpClient.HttpClient>) =>
  content as unknown as View.Content<M, never>

/** Starting a course of one's own, at the head of the pages it's started from. */
export const NewCourseLink = <M>(h: Html.H<M>, emphasis: "primary" | "soft" = "primary") =>
  NavLink(h, { label: "New course", href: AppRoute.NewCourse.href(), emphasis, icon: "plus" })

interface FailureOptions<M> {
  readonly cause: Cause.Cause<unknown>
  /** What didn't load, mid-sentence: "your courses". */
  readonly what: string
  /** The page to come back to after signing in. */
  readonly returnTo: string
  readonly onRetry?: M
  readonly retrying?: boolean
  /** Where to go when it isn't there. Your courses, when not given. */
  readonly away?: { readonly label: string; readonly href: string }
}

/** What went wrong, and what to do about it. */
export const Failure = <M>(
  h: Html.H<M>,
  { away, cause, onRetry, retrying = false, returnTo, what }: FailureOptions<M>
) => {
  const status = statusOf(cause)
  if (status === 401) return Text(h).attr("role", "alert").children(SignInLink(h, returnTo), ` to see ${what}.`)
  const kind: LoadFailure = status === 403 || status === 404 ? "missing" : "failed"
  return ErrorState(h, {
    cause: kind,
    what,
    retrying,
    ...(onRetry === undefined ? {} : { onRetry }),
    ...(kind === "missing" ? { link: away ?? { label: "Your courses", href: AppRoute.Today.href() } } : {})
  })
}

/** Said to screen readers while something loads, with the space it will take held still on the page. */
export const Loading = <M>(h: Html.H<M>, what: string, lines = 3) =>
  Stack(h, { gap: 3 })
    .attr("role", "status")
    .children(Text(h, { tone: "muted" }).children(what), Skeleton(h, { lines }))

/** A page's column: its heading, then what it shows. */
export const Page =
  <M>(h: Html.H<M>, title: string) =>
  (...children: View.Children<M, never>) =>
    stack(h.section, { gap: 6 }).children(Heading(h, 1).children(title), ...children)
