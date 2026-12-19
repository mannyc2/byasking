import type { CourseView } from "@tutor/core/views"
import { Heading, Row, Span, Stack, stack, Text } from "@tutor/design-system/web"
import { Cause } from "effect"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { ApiFailed } from "../services/apiClient.ts"

/** A page's column: its heading, then what it shows. */
export const Page =
  <M>(h: Html.H<M>, title: string) =>
  (...children: View.Children<M, never>) =>
    stack(h.section.class("t-page"), { gap: 6 }).children(Heading(h, 1).children(title), ...children)

/** Sign-in is a page of the API Worker, so the link leaves the app. */
export const SignInLink = <M>(h: Html.H<M>, returnTo: string) =>
  h.a
    .attr("href", `/sign-in?return_to=${encodeURIComponent(returnTo)}`)
    .attr("rel", "external")
    .children("Sign in")

const statusOf = (cause: Cause.Cause<unknown>) => {
  const error = Cause.squash(cause)
  return error instanceof ApiFailed ? error.status : 0
}

/** What went wrong, and what to do about it. */
export const Failure = <M>(h: Html.H<M>, cause: Cause.Cause<unknown>, returnTo: string) => {
  const status = statusOf(cause)
  const alert = Text(h).attr("role", "alert")
  if (status === 401) return alert.children(SignInLink(h, returnTo), " to see your courses.")
  if (status === 404) return alert.children("This course isn't in your account.")
  return alert.children("The tutor couldn't be reached. Try again in a minute.")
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
