import { secretOf, TokensMessage, tokensLogic, tokensParts } from "@tutor/client/settingsTokens"
import { Tokens } from "@tutor/ui/account/web"
import { Effect, Redacted, Schema } from "effect"
import { Command, Component } from "effect/ui"
import { Html } from "effect/ui/html"
import { SettingsLive } from "../live.ts"
import { freshSignIn, host, Loaded } from "./common.ts"

/** The secret goes to the clipboard and nowhere else. A browser that refuses leaves it on screen to select. */
const Copy = Command.make("CopyToken", { args: { secret: Schema.Redacted(Schema.String) } }, ({ secret }) =>
  Effect.tryPromise(() => globalThis.navigator.clipboard.writeText(Redacted.value(secret))).pipe(
    Effect.as(TokensMessage.Copied()),
    Effect.orElseSucceed(() => Component.noop)
  )
)

export const TokensSection = Html.component(tokensLogic(host))
  .make({
    update: {
      PressedCopy: ($) => {
        const secret = secretOf($.model)
        return secret === undefined ? $.model : $.run(Copy.make({ secret }))
      }
    },
    view: (h, model) =>
      Loaded(
        h,
        h.queries.tokens,
        { what: "your tokens", tab: "connections", onRetry: TokensMessage.PressedRetry() },
        (list) =>
          Tokens(
            h,
            {
              ...tokensParts(model, h.props.now, list),
              // The dialog that's open says what went wrong in it.
              error: (model.making ? model.createError : model.error) ?? undefined,
              making: model.making,
              onMake: TokensMessage.PressedMake(),
              onClose: TokensMessage.PressedClose()
            },
            model.stale ? freshSignIn(h, { doing: "Making a token", next: "make it", tab: "connections" }) : undefined
          )
      )
  })
  .pipe(Component.provide(SettingsLive))
