import type { Native } from "@effect/ui-native"
import { Heading, Stack, Text } from "@tutor/design-system/native"
import { BrandMark } from "../brand-mark/brand-mark.native.ts"
import { Tile } from "../tile/tile.native.ts"
import type { AuthCardOptions, AuthCardSlots } from "./auth-card.logic.ts"

/** A phone's sign-in page is the card: it has no edge of its own there. */
export const AuthCard = <M, R = never>(
  h: Native.Tags<M>,
  o: AuthCardOptions,
  content: Native.NoTextInput<M, R>,
  slots: AuthCardSlots<Native.NoTextInput<M, R>> = {}
) =>
  Stack(h, { gap: 6 }).children(
    Stack(h, { gap: 3, align: "center" }).children(
      slots.mark ?? (o.icon === undefined ? BrandMark(h, { size: "large" }) : Tile(h, { icon: o.icon, size: "large" })),
      Heading(h, 1).style({ textAlign: "center" }).children(o.title),
      o.lead !== undefined && Text(h, { tone: "quiet" }).style({ textAlign: "center" }).children(o.lead)
    ),
    h.view.children(content),
    slots.foot !== undefined && h.view.children(slots.foot)
  )
