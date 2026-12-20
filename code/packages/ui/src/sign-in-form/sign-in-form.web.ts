import { Announce, Heading, NavLink, Pressable, Row, Stack, Text, TextField, Time } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { signInForm, type SignInFormOptions, signInIntro, signInStatus, termsWords } from "./sign-in-form.logic.ts"

const Note = <M>(h: Html.H<M>, o: SignInFormOptions<M>) => {
  switch (o.state._tag) {
    case "Sent":
      return Text(h, { tone: "quiet" }).children(`We sent a link to ${o.email.trim()}. Open it on this device.`)
    case "Limited":
      return Text(h, { tone: "quiet" }).children(
        "You've asked for several links. You can ask again ",
        Time(h, { at: o.state.retryAt, now: o.now }),
        "."
      )
    default:
      return null
  }
}

export const SignInForm = <M>(h: Html.H<M>, o: SignInFormOptions<M>) => {
  const { field, submit } = signInForm(o)
  const page = o.form !== "inline"
  return Stack(h, { gap: page ? 5 : 3 })
    .class("c-auth-form")
    .children(
      page &&
        Stack(h, { gap: 2 }).children(
          Heading(h, 1).children("Sign in"),
          Text(h, { tone: "quiet" }).children(signInIntro)
        ),
      TextField(h, field),
      Pressable(h, submit).class("c-auth-submit"),
      Note(h, o),
      page &&
        o.links !== undefined &&
        Stack(h, { gap: 1 }).children(
          Text(h, { role: "small", tone: "muted" }).children(termsWords),
          Row(h, { gap: 4, wrap: true }).children(
            NavLink(h, { label: "Terms", href: o.links.terms }),
            NavLink(h, { label: "Privacy notice", href: o.links.privacy })
          )
        ),
      Announce(h, { text: signInStatus(o) })
    )
}
