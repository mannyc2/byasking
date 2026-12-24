/**
 * Personal tokens for scripts and agents without a sign-in. A new one's
 * secret shows once; Copy hands it to the share sheet, whose first action is
 * Copy, and nothing else on the phone keeps it.
 */
import { Native } from "@effect/ui-native"
import { Share } from "@effect/ui-native/kit"
import { secretOf, TokensMessage, tokensLogic, tokensParts } from "@tutor/client/settingsTokens"
import { Text } from "@tutor/design-system/native"
import { Tokens } from "@tutor/ui/account/native"
import { Redacted, Result } from "effect"
import { Command, Component } from "effect/ui"
import { SettingsLive } from "../../services/settings.ts"
import { FreshSignIn, host, Loaded } from "./common.ts"

/** The share sheet, with the secret as its text. Shared counts as copied; dismissed leaves it on screen. */
const shareSecret = (secret: Redacted.Redacted<string>) =>
  Share.Share.make({ message: Redacted.value(secret), title: "Your new token" }).pipe(
    Command.map((shared) =>
      Result.isSuccess(shared) && shared.success.action === "shared" ? TokensMessage.Copied() : Component.noop
    )
  )

export const TokensSection = Native.component(tokensLogic(host))
  .make({
    update: {
      PressedCopy: ($) => {
        const secret = secretOf($.model)
        return secret === undefined ? $.model : $.run(shareSecret(secret))
      }
    },
    view: (h, model) => {
      if (model.stale) {
        const back = TokensMessage.LeftSignIn()
        return FreshSignIn(h, { doing: "Making a token", onSignedIn: back, onCancel: back })
      }
      return Loaded(
        h,
        h.queries.tokens,
        { what: "your tokens", tab: "tokens", onRetry: TokensMessage.PressedRetry() },
        (list) =>
          h.view.style({ gap: 16 }).children(
            // The surface shows only a revoke's failure, in its dialog.
            model.createError !== null && Text(h).prop("role", "alert").children(model.createError),
            Tokens(h, tokensParts(model, h.props.now, list))
          )
      )
    }
  })
  .pipe(Component.provide(SettingsLive))
