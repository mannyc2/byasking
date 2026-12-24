import { Announce, ChoiceGroup, Command, Dialog, Pressable, Stack, TextField } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { Badge } from "../badge/badge.web.ts"
import { ConfirmDialog } from "../confirm-dialog/confirm-dialog.view.ts"
import { revokeButton, revokedWords, usedMeta } from "../connected-agents/connected-agents.logic.ts"
import { DataList } from "../data-list/data-list.web.ts"
import { Meta } from "../meta/meta.web.ts"
import { Panel } from "../panel/panel.web.ts"
import { StatusLine } from "../status-line/status-line.web.ts"
import {
  makeTokenHead,
  onceHead,
  revokeToken,
  shownOnce,
  tokenMeta,
  type TokenRow,
  type TokensDialogOptions,
  tokensForm,
  tokensHead,
  type TokensOptions,
  tokensStatus
} from "./tokens.logic.ts"
import type { Content } from "../kit/kit.ts"
import { webKit } from "../kit/kit.web.ts"

/** What stands in for a button when the sign-in is too old for it: why, and the way to a fresh one. */
export interface SignInSlot<M> {
  readonly notice: Content<M>
  readonly action: Content<M>
}

/** Takes a name and a scope, then turns into the secret. Only Done closes that, so a press outside can't lose it. */
const NewToken = <M>(h: Html.H<M>, o: TokensDialogOptions<M>, signIn: SignInSlot<M> | undefined) => {
  const key = `${o.key}:new`
  const once = shownOnce(o)
  if (once !== undefined) {
    return Dialog(
      h,
      { key, open: true, title: onceHead.title, description: onceHead.detail, locked: true, onClose: o.onDismiss },
      h.div.class("c-settings-secret").children(Command(h, once.command)),
      [Pressable(h, once.done).key("done")]
    )
  }
  const { create, name, scope } = tokensForm(o)
  const busy = o.state._tag === "Creating"
  return Dialog(
    h,
    { key, open: o.making, title: makeTokenHead.title, locked: busy, onClose: o.onClose },
    Stack(h, { gap: 5 }).children(
      TextField(h, name),
      ChoiceGroup(h, scope),
      signIn?.notice,
      o.making && o.error !== undefined && StatusLine(h, { words: o.error })
    ),
    // Without a `cancel` focus starts on the name, which is what the dialog is for.
    [
      Pressable(h, { label: "Cancel", disabled: busy, onPress: o.onClose }).key("cancel"),
      signIn?.action ?? Pressable(h, create).key("create")
    ]
  )
}

const tokenRow = <M>(h: Html.H<M>, o: TokensOptions<M>, token: TokenRow) => {
  const revoke = revokeButton(token, o.onRevoke)
  return {
    key: token.key,
    title: token.name,
    meta: Meta(h, [...tokenMeta(token, o.now), usedMeta(token.lastUsed, o.now)]),
    act: revoke === undefined ? Badge(h, { label: revokedWords }) : Pressable(h, revoke)
  }
}

export const Tokens = <M>(h: Html.H<M>, o: TokensDialogOptions<M>, signIn?: SignInSlot<M>) =>
  h.div.class("c-settings").children(
    Panel(
      h,
      { ...tokensHead, flush: true },
      o.tokens.length === 0
        ? undefined
        : DataList(
            h,
            { label: tokensHead.title },
            o.tokens.map((token) => tokenRow(h, o, token))
          ),
      { actions: Pressable(h, { label: "New token", icon: "plus", size: "small", onPress: o.onMake }) }
    ),
    NewToken(h, o, signIn),
    ConfirmDialog(webKit(h), revokeToken(o)),
    Announce(h, { text: tokensStatus(o) })
  )
