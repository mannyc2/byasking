import type { Native } from "@effect/ui-native"
import { Menu, Row, Stack, Text } from "@tutor/design-system/native"
import { Avatar } from "../avatar/avatar.native.ts"
import { accountMenu, type AccountMenuOptions } from "./account-menu.logic.ts"

/** Who is signed in, and the menu beside them. */
export const AccountMenu = <M>(h: Native.Tags<M>, o: AccountMenuOptions<M>) =>
  Row(h, { gap: 3 }).children(
    Avatar(h, { name: o.name }),
    Stack(h, { gap: 0 })
      .style({ flexGrow: 1, flexShrink: 1 })
      .children(
        Text(h, { role: "label" }).children(o.name),
        Text(h, { role: "small", tone: "muted" }).children(o.email)
      ),
    Menu(h, accountMenu(o))
  )
