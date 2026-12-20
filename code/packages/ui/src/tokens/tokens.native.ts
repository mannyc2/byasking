import type { Native } from "@effect/ui-native"
import {
  ChoiceGroup,
  Command,
  Facts,
  Icon,
  Pressable,
  Row,
  Stack,
  Text,
  TextField,
  Time
} from "@tutor/design-system/native"
import { textStyle } from "@tutor/design-system/native/theme"
import { ConfirmDialog } from "../confirm-dialog/confirm-dialog.native.ts"
import { revokeButton, revokedWords } from "../connected-agents/connected-agents.logic.ts"
import { DataList } from "../data-list/data-list.native.ts"
import { Section } from "../page/page.native.ts"
import {
  onceWords,
  revokeToken,
  shownOnce,
  type TokenRow,
  tokenScopeWords,
  tokensForm,
  type TokensOptions,
  tokensStatus
} from "./tokens.logic.ts"
import { Status } from "../sign-in-form/status.native.ts"

const Make = <M>(h: Native.Tags<M>, o: TokensOptions<M>) => {
  const once = shownOnce(o)
  if (once !== undefined) {
    return Stack(h, { gap: 3 }).children(
      Command(h, once.command),
      Row(h, { gap: 2 }).children(
        Icon(h, { name: "notice", role: "small" }),
        Text(h, { tone: "quiet" }).children(onceWords)
      ),
      Pressable(h, once.done)
    )
  }
  const { create, name, scope } = tokensForm(o)
  return Stack(h, { gap: 4 }).children(TextField(h, name), ChoiceGroup(h, scope), Pressable(h, create))
}

const tokenRow = <M>(h: Native.Tags<M>, o: TokensOptions<M>, token: TokenRow) => {
  const revoke = revokeButton(token, o.onRevoke)
  return {
    key: token.key,
    title: token.name,
    ends: [
      Facts(h, { layout: "rows" }, [
        { label: "Ends in", value: Text(h).style(textStyle.code).children(token.lastFour) },
        { label: "Can", value: tokenScopeWords[token.scope] },
        { label: "Made", value: Time(h, { at: token.created, now: o.now, form: "date" }) },
        { label: "Last used", value: token.lastUsed === null ? "Never" : Time(h, { at: token.lastUsed, now: o.now }) }
      ]),
      revoke === undefined ? Text(h, { role: "small", tone: "muted" }).children(revokedWords) : Pressable(h, revoke)
    ]
  }
}

export const Tokens = <M>(h: Native.Tags<M>, o: TokensOptions<M>) =>
  Stack(h, { gap: 8 }).children(
    Section(h, { title: "Make a token" }, Make(h, o)),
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
    ConfirmDialog(h, revokeToken(o)),
    Status(h, `${o.key}:status`, { text: tokensStatus(o) })
  )
