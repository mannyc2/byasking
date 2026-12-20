import {
  Announce,
  ChoiceGroup,
  Command,
  Facts,
  Icon,
  Pressable,
  Row,
  Span,
  Stack,
  Text,
  TextField,
  Time
} from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { ConfirmDialog } from "../confirm-dialog/confirm-dialog.web.ts"
import { revokeButton, revokedWords } from "../connected-agents/connected-agents.logic.ts"
import { DataList } from "../data-list/data-list.web.ts"
import { Section } from "../page/page.web.ts"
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

const Make = <M>(h: Html.H<M>, o: TokensOptions<M>) => {
  const once = shownOnce(o)
  if (once !== undefined) {
    return Stack(h, { gap: 3, align: "start" }).children(
      h.div.class("c-settings-secret").children(Command(h, once.command)),
      Row(h, { gap: 2 }).children(
        Icon(h, { name: "notice", role: "small" }),
        Text(h, { tone: "quiet" }).children(onceWords)
      ),
      Pressable(h, once.done)
    )
  }
  const { create, name, scope } = tokensForm(o)
  return Stack(h, { gap: 4, align: "start" }).children(
    h.div.class("c-settings-field").children(TextField(h, name)),
    ChoiceGroup(h, scope),
    Pressable(h, create)
  )
}

const tokenRow = <M>(h: Html.H<M>, o: TokensOptions<M>, token: TokenRow) => {
  const revoke = revokeButton(token, o.onRevoke)
  return {
    key: token.key,
    title: token.name,
    ends: [
      Facts(h, { layout: "columns" }, [
        { label: "Ends in", value: h.code.class("c-settings-code").children(token.lastFour) },
        { label: "Can", value: tokenScopeWords[token.scope] },
        { label: "Made", value: Time(h, { at: token.created, now: o.now, form: "date" }) },
        { label: "Last used", value: token.lastUsed === null ? "Never" : Time(h, { at: token.lastUsed, now: o.now }) }
      ]),
      revoke === undefined ? Span(h, { role: "small", tone: "muted" }).children(revokedWords) : Pressable(h, revoke)
    ]
  }
}

export const Tokens = <M>(h: Html.H<M>, o: TokensOptions<M>) =>
  Stack(h, { gap: 8 })
    .class("c-settings")
    .children(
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
      Announce(h, { text: tokensStatus(o) })
    )
