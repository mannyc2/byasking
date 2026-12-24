import type { Native } from "@effect/ui-native"
import { Announce, ChoiceGroup, Command, Pressable, Stack, TextField } from "@tutor/design-system/native"
import { Badge } from "../badge/badge.native.ts"
import { ConfirmDialog } from "../confirm-dialog/confirm-dialog.view.ts"
import { revokeButton, revokedWords, usedMeta } from "../connected-agents/connected-agents.logic.ts"
import { DataList } from "../data-list/data-list.native.ts"
import { Meta } from "../meta/meta.native.ts"
import { Section } from "../page/page.native.ts"
import { Panel } from "../panel/panel.native.ts"

import { Tile } from "../tile/tile.native.ts"
import {
  makeTokenHead,
  onceHead,
  revokeToken,
  shownOnce,
  tokenMeta,
  type TokenRow,
  tokensForm,
  type TokensOptions,
  tokensStatus
} from "./tokens.logic.ts"
import { nativeKit } from "../kit/kit.native.ts"

const Make = <M>(h: Native.Tags<M>, o: TokensOptions<M>) => {
  const once = shownOnce(o)
  const lead = Tile(h, { icon: "key", tone: once === undefined ? "tint" : "solid" })
  if (once !== undefined) return Panel(h, onceHead, Command(h, once.command), { lead, foot: Pressable(h, once.done) })
  const { create, name, scope } = tokensForm(o)
  return Panel(h, makeTokenHead, Stack(h, { gap: 5 }).children(TextField(h, name), ChoiceGroup(h, scope)), {
    lead,
    foot: Pressable(h, create)
  })
}

const tokenRow = <M>(h: Native.Tags<M>, o: TokensOptions<M>, token: TokenRow) => {
  const revoke = revokeButton(token, o.onRevoke)
  return {
    key: token.key,
    title: token.name,
    meta: Meta(h, [...tokenMeta(token, o.now), usedMeta(token.lastUsed, o.now)]),
    ends: [revoke === undefined ? Badge(h, { label: revokedWords }) : Pressable(h, revoke)]
  }
}

export const Tokens = <M>(h: Native.Tags<M>, o: TokensOptions<M>) =>
  Stack(h, { gap: 6 }).children(
    Make(h, o),
    o.tokens.length > 0 &&
      Section(
        h,
        { title: "Your tokens" },
        DataList(
          h,
          { label: "Your tokens" },
          o.tokens.map((token) => tokenRow(h, o, token))
        )
      ),
    ConfirmDialog(nativeKit(h), revokeToken(o)),
    Announce(h, { key: `${o.key}:status`, text: tokensStatus(o) })
  )
