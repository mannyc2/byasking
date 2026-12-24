import type { ScreenKit, ScreenLinkKit } from "../kit/kit.ts"
import {
  signInForm,
  type SignInFormOptions,
  signInIntro,
  signInStatus,
  signInTitle,
  termsWords
} from "./sign-in-form.logic.ts"

const Note = <M>(Ui: ScreenKit<M>, o: SignInFormOptions<M>) => {
  switch (o.state._tag) {
    case "Sent":
      return Ui.Text({ tone: "quiet" }).children(`We sent a link to ${o.email.trim()}. Open it on this device.`)
    case "Limited":
      return Ui.Text({ tone: "quiet" }).children(
        "You've asked for several links. You can ask again ",
        Ui.Time({ at: o.state.retryAt, now: o.now, ...(Ui.surface === "native" && { tone: "quiet" }) }),
        "."
      )
    default:
      return null
  }
}

const Terms = <M>(Ui: ScreenLinkKit<M>, links: NonNullable<SignInFormOptions<M>["links"]>) =>
  Ui.Stack({ gap: Ui.surface === "web" ? 2 : 1, align: "center" }).children(
    Ui.look(Ui.Text({ role: "small", tone: "muted" }), { native: { textAlign: "center" } }).children(termsWords),
    Ui.Row({ gap: 4, wrap: true, justify: "center" }).children(
      Ui.NavLink({ key: "terms", label: "Terms", href: links.terms }),
      Ui.NavLink({ key: "privacy", label: "Privacy notice", href: links.privacy })
    )
  )

export const SignInForm = <M>(Ui: ScreenLinkKit<M>, o: SignInFormOptions<M>) => {
  const { field, submit } = signInForm(o)
  const inline = o.form === "inline"
  // On a phone the field says a failure itself.
  const status = Ui.surface === "native" && o.state._tag === "Failed" ? "" : signInStatus(o)
  const controls = Ui.Stack({ gap: inline ? 3 : 4 }).children(
    Ui.TextField(field),
    inline && Ui.surface === "native" ? Ui.Pressable(submit) : Ui.MainButton(submit),
    Note(Ui, o),
    Ui.Announce({ key: `${o.key}:status`, text: status })
  )
  if (inline) return Ui.look(controls, { web: "c-auth-inline" })
  return Ui.AuthCard(
    { title: signInTitle, lead: signInIntro },
    controls,
    o.links === undefined ? {} : { foot: Terms(Ui, o.links) }
  )
}
