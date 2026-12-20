import type { Native } from "@effect/ui-native"
import { Box, Divider, Heading, NavLink, Stack, Text } from "@tutor/design-system/native"
import { textStyle } from "@tutor/design-system/native/theme"
import { DataList } from "../data-list/data-list.native.ts"
import { magicLinkEmail, type MagicLinkEmailOptions, nudgeEmail, type NudgeEmailOptions } from "./emails.logic.ts"

/** The mail's panel, as Mail on the phone draws it: the surface on the ground. */
const Mail = <M>(h: Native.Tags<M>) => Box(h, { pad: 6, surface: "surface", line: true, radius: 3 })

/** The sign-in mail, as its HTML is drawn. */
export const MagicLinkEmail = <M>(h: Native.Tags<M>, o: MagicLinkEmailOptions) => {
  const c = magicLinkEmail(o)
  return Mail(h).children(
    Stack(h, { gap: 4 }).children(
      Heading(h, 2).children(c.title),
      Text(h).children(c.message),
      c.link !== undefined && NavLink(h, { label: c.action, href: c.link, emphasis: "primary" }),
      Text(h, { tone: "quiet" }).children(c.expiry),
      c.link !== undefined &&
        Stack(h, { gap: 1 }).children(
          Text(h, { role: "small", tone: "muted" }).children(c.fallback),
          Text(h, { role: "small" }).style({ fontFamily: textStyle.code.fontFamily }).children(c.link)
        ),
      Divider(h, { space: 2 }),
      Text(h, { role: "small", tone: "muted" }).children(c.footer)
    )
  )
}

/** The reminder that reviews are due, as its HTML is drawn. */
export const NudgeEmail = <M>(h: Native.Tags<M>, o: NudgeEmailOptions) => {
  const c = nudgeEmail(o)
  return Mail(h).children(
    Stack(h, { gap: 4 }).children(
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
