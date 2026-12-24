import { Menu, Span } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { Avatar } from "../avatar/avatar.web.ts"
import { accountMenu, type AccountMenuOptions } from "./account-menu.logic.ts"

/** Who is signed in: their initials, their name over their address, and the menu. A phone's top bar keeps the first and last. */
export const AccountMenu = <M>(h: Html.H<M>, o: AccountMenuOptions<M>) =>
  h.div
    .class("c-account")
    .children(
      Avatar(h, { name: o.name }),
      h.div
        .class("c-account-words")
        .children(
          Span(h, { role: "label" }).children(o.name),
          Span(h, { role: "small", tone: "muted" }).attr("title", o.email).children(o.email)
        ),
      Menu(h, accountMenu(o))
    )
