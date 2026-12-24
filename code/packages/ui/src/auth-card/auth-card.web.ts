import { Heading, Stack, Text } from "@tutor/design-system/web"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { BrandMark } from "../brand-mark/brand-mark.web.ts"
import { Tile } from "../tile/tile.web.ts"
import type { AuthCardOptions, AuthCardSlots } from "./auth-card.logic.ts"

export const AuthCard = <M>(
  h: Html.H<M>,
  o: AuthCardOptions,
  content: View.Input<M>,
  slots: AuthCardSlots<View.Input<M>> = {}
) =>
  h.div.class("c-panel c-auth").children(
    Stack(h, { gap: 3, align: "center" })
      .class("c-auth-head")
      .children(
        slots.mark ??
          (o.icon === undefined ? BrandMark(h, { size: "large" }) : Tile(h, { icon: o.icon, size: "large" })),
        Heading(h, 1).children(o.title),
        o.lead !== undefined && Text(h, { tone: "quiet" }).children(o.lead)
      ),
    h.div.class("c-auth-body").children(content),
    slots.foot !== undefined && h.div.class("c-auth-foot").children(slots.foot)
  )
