import { Menu, Row, Span, Stack } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { accountMenu, type AccountMenuOptions } from "./account-menu.logic.ts"

/** The learner's name and address, each on its own line, and the menu beside them. */
export const AccountMenu = <M>(h: Html.H<M>, o: AccountMenuOptions<M>) =>
  Row(h, { gap: 3, justify: "between" }).children(
    Stack(h, { gap: 0 }).children(
      Span(h, { role: "label" }).children(o.name),
      Span(h, { role: "small", tone: "muted" }).class("c-account-email").children(o.email)
    ),
    Menu(h, accountMenu(o))
  )
