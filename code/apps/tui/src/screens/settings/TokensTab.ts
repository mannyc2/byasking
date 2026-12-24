import { OpenTui, OpenTuiCommand } from "@effect/ui-opentui"
import { secretOf, TokensMessage, tokensLogic, tokensParts } from "@tutor/client/settingsTokens"
import { Stack } from "@tutor/design-system/tui"
import { Tokens } from "@tutor/ui/account/tui"
import { Redacted } from "effect"
import { Command, Component } from "effect/ui"
import { Problem } from "../parts.ts"
import { host, Loaded } from "./common.ts"

export const TokensTab = OpenTui.component(tokensLogic(host)).make({
  update: {
    PressedCopy: ($) => {
      const secret = secretOf($.model)
      return secret === undefined
        ? $.model
        : $.run(
            OpenTuiCommand.WriteClipboardText.make({ text: Redacted.value(secret) }).pipe(
              Command.map(({ status }) =>
                status === "written" || status === "sent" ? TokensMessage.Copied() : Component.noop
              )
            )
          )
    }
  },
  view: (h, model) =>
    Loaded(h, h.queries.tokens, { what: "your tokens", onRetry: TokensMessage.PressedRetry() }, (list) =>
      Stack(h, { gap: 4 }).children(Problem(h, model.createError), Tokens(h, tokensParts(model, h.props.now, list)))
    )
})
