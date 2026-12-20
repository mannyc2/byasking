import type { CourseView } from "@tutor/core/views"
import { Heading, NavLink, Row, Span, Stack, stack, Text } from "@tutor/design-system/web"
import type { LoadFailure } from "@tutor/ui/logic"
import { ErrorState } from "@tutor/ui/web"
import { Cause } from "effect"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { ApiFailed } from "../services/apiClient.ts"

/** A page's column: its heading, then what it shows. */
export const Page =
  <M>(h: Html.H<M>, title: string) =>
  (...children: View.Children<M, never>) =>
    stack(h.section, { gap: 6 }).children(Heading(h, 1).children(title), ...children)

/** Sign-in is a page of the API Worker, so the link leaves the app. */
export const SignInLink = <M>(h: Html.H<M>, returnTo: string) =>
  NavLink(h, { label: "Sign in", href: `/sign-in?return_to=${encodeURIComponent(returnTo)}` }).attr("rel", "external")

/** The status of the call that failed, or 0 when no answer came back. */
export const statusOf = (cause: Cause.Cause<unknown>) => {
  const error = Cause.squash(cause)
  return error instanceof ApiFailed ? error.status : 0
}

interface FailureOptions<M> {
  readonly cause: Cause.Cause<unknown>
  /** What didn't load, mid-sentence: "your courses". */
  readonly what: string
  /** The page to come back to after signing in. */
  readonly returnTo: string
  readonly onRetry?: M
  readonly retrying?: boolean
}

/** What went wrong, and what to do about it. */
export const Failure = <M>(h: Html.H<M>, { cause, onRetry, retrying = false, returnTo, what }: FailureOptions<M>) => {
  const status = statusOf(cause)
  if (status === 401) return Text(h).attr("role", "alert").children(SignInLink(h, returnTo), ` to see ${what}.`)
  const kind: LoadFailure = status === 403 || status === 404 ? "missing" : "failed"
  return ErrorState(h, {
    cause: kind,
    what,
    retrying,
    ...(onRetry === undefined ? {} : { onRetry }),
    ...(kind === "missing" ? { link: { label: "Your courses", href: AppRoute.Today.href() } } : {})
  })
}

export const Loading = <M>(h: Html.H<M>, what: string) =>
  Text(h, { tone: "muted" }).attr("role", "status").children(what)

/** A misconception's code as people read it: `confuses_area_with_side` becomes "Confuses area with side". */
const inWords = (code: string) => code.charAt(0).toUpperCase() + code.slice(1).replaceAll("_", " ")

/** A course's skills in prerequisite order, each with how far the learner has got. */
export const SkillList = <M>(h: Html.H<M>, skills: CourseView["skills"]) =>
  stack(h.ul.class("t-list").attr("aria-label", "Skills"), { gap: 3 }).children(
    skills.map((skill) =>
      h.li.key(skill.skillId).children(
        Row(h, { gap: 3, justify: "between" }).children(
          Stack(h, { gap: 0 }).children(
            Text(h).children(skill.name),
            skill.misconceptions.map((code) =>
              Text(h, { role: "small", tone: "quiet" }).key(code).children(inWords(code))
            )
          ),
          Span(h, { role: "small", tone: "muted", nowrap: true, numeric: true }).children(`Level ${skill.level} of 5`)
        )
      )
    )
  )
