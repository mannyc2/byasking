import type { ScreenKit, ScreenLinkKit } from "../kit/kit.ts"
import { magicLinkEmail, type MagicLinkEmailOptions, nudgeEmail, type NudgeEmailOptions } from "./emails.logic.ts"

/** The mail's panel, as a reader's mail client draws it: the surface on the ground, and on the web the theme always light. */
const Mail = <M>(Ui: ScreenKit<M>, subject: string) => {
  const web = Ui.surface === "web"
  const panel = Ui.Box({ pad: web ? 8 : 6, surface: "surface", line: true, radius: 3 })
  return web
    ? Ui.named(Ui.look(panel, { web: "c-email", attrs: { "data-theme": "light" } }), "article", subject)
    : panel
}

const Lines = <M>(Ui: ScreenKit<M>) => Ui.Stack({ gap: 4, align: Ui.surface === "web" ? "start" : "stretch" })

/** The sign-in mail, as its HTML is drawn. */
export const MagicLinkEmail = <M>(Ui: ScreenLinkKit<M>, o: MagicLinkEmailOptions) => {
  const c = magicLinkEmail(o)
  return Mail(Ui, c.subject).children(
    Lines(Ui).children(
      Ui.Heading(2).children(c.title),
      Ui.Text().children(c.message),
      c.link !== undefined && Ui.NavLink({ key: "link", label: c.action, href: c.link, emphasis: "primary" }),
      Ui.Text({ tone: "quiet" }).children(c.expiry),
      c.link !== undefined &&
        Ui.Stack({ gap: 1 }).children(
          Ui.Text({ role: "small", tone: "muted" }).children(c.fallback),
          Ui.Code().children(c.link)
        ),
      Ui.Divider({ space: 2 }),
      Ui.Text({ role: "small", tone: "muted" }).children(c.footer)
    )
  )
}

/** The reminder that reviews are due, as its HTML is drawn. */
export const NudgeEmail = <M>(Ui: ScreenLinkKit<M>, o: NudgeEmailOptions) => {
  const c = nudgeEmail(o)
  return Mail(Ui, c.subject).children(
    Lines(Ui).children(
      Ui.Heading(2).children(c.summary),
      Ui.Wrap(
        "c-email-reviews",
        Ui.DataList(
          { label: "Reviews due", compact: true },
          c.reviews.map(({ course, key, skill }) => ({ key, title: skill, detail: course }))
        )
      ),
      c.more !== undefined && Ui.Text({ tone: "quiet" }).children(c.more),
      c.openUrl !== undefined && Ui.NavLink({ key: "open", label: c.action, href: c.openUrl, emphasis: "primary" }),
      Ui.Divider({ space: 2 }),
      Ui.Text({ role: "small", tone: "muted" }).children(c.footer),
      c.unsubscribeUrl !== undefined && Ui.NavLink({ key: "stop", label: c.unsubscribe, href: c.unsubscribeUrl })
    )
  )
}
