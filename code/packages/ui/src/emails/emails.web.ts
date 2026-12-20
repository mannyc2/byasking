import { Box, Divider, Heading, NavLink, Stack, Text } from "@tutor/design-system/web"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { DataList } from "../data-list/data-list.web.ts"
import { magicLinkEmail, type MagicLinkEmailOptions, nudgeEmail, type NudgeEmailOptions } from "./emails.logic.ts"

/** The mail's panel, as a reader's mail client draws it: the surface on the ground, the theme always light. */
const Mail = <M>(h: Html.H<M>, subject: string, content: View.Content<M, never>) =>
  Box(h, { pad: 8, surface: "surface", line: true, radius: 3 })
    .class("c-email")
    .attrs({ role: "article", "aria-label": subject, "data-theme": "light" })
    .children(content)

/** The sign-in mail, as its HTML is drawn. */
export const MagicLinkEmail = <M>(h: Html.H<M>, o: MagicLinkEmailOptions) => {
  const c = magicLinkEmail(o)
  return Mail(
    h,
    c.subject,
    Stack(h, { gap: 4, align: "start" }).children(
      Heading(h, 2).children(c.title),
      Text(h).children(c.message),
      c.link !== undefined && NavLink(h, { label: c.action, href: c.link, emphasis: "primary" }),
      Text(h, { tone: "quiet" }).children(c.expiry),
      c.link !== undefined &&
        Stack(h, { gap: 1 }).children(
          Text(h, { role: "small", tone: "muted" }).children(c.fallback),
          h.code.class("c-email-address").children(c.link)
        ),
      Divider(h, { space: 2 }),
      Text(h, { role: "small", tone: "muted" }).children(c.footer)
    )
  )
}

/** The reminder that reviews are due, as its HTML is drawn. */
export const NudgeEmail = <M>(h: Html.H<M>, o: NudgeEmailOptions) => {
  const c = nudgeEmail(o)
  return Mail(
    h,
    c.subject,
    Stack(h, { gap: 4, align: "start" }).children(
      Heading(h, 2).children(c.summary),
      DataList(
        h,
        { label: "Reviews due", compact: true },
        c.reviews.map(({ course, key, skill }) => ({ key, title: skill, detail: course }))
      ),
      c.more !== undefined && Text(h, { tone: "quiet" }).children(c.more),
      c.openUrl !== undefined && NavLink(h, { label: c.action, href: c.openUrl, emphasis: "primary" }),
      Divider(h, { space: 2 }),
      Text(h, { role: "small", tone: "muted" }).children(c.footer),
      c.unsubscribeUrl !== undefined && NavLink(h, { label: c.unsubscribe, href: c.unsubscribeUrl })
    )
  )
}
