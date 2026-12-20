import type { OpenTui } from "@effect/ui-opentui"
import { Menu, Row, Stack, Text } from "@tutor/design-system/tui"
import { accountMenu, type AccountMenuOptions } from "./account-menu.logic.ts"

/** The learner's name and address, each on its own line, and the menu beside them. */
export const AccountMenu = <M>(h: OpenTui.Tags<M>, o: AccountMenuOptions<M>) =>
  Row(h, { gap: 4, align: "start" }).children(
    Stack(h).children(
      Text(h, { role: "label", nowrap: true }).children(o.name),
      Text(h, { tone: "muted", nowrap: true }).children(o.email)
    ),
    Menu(h, accountMenu(o))
  )
