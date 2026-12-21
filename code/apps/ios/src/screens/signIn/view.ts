/** Sign-in's steps, each the shared component the web draws, framed for the phone. */
import type { Native } from "@effect/ui-native"
import { SafeArea } from "@effect/ui-native/kit"
import { Notice, Pressable, Row, SecretField, Stack, Text } from "@tutor/design-system/native"
import { color, kitHelper } from "@tutor/design-system/native/theme"
import { space } from "@tutor/design-system/tokens"
import { AgeGate, CheckEmail, DeviceCode, SignInForm } from "@tutor/ui/account/native"
import { type DateTime, Redacted } from "effect"
import { SITE_ORIGIN } from "../../routes.ts"
import { looksLikeBearer } from "../../services/auth.ts"
import { MIN_AGE, SignInMessage, type SignInModel, shortAddress, tokenWords } from "./model.ts"

type H = Native.H<SignInMessage>
type Props = { readonly expired: boolean; readonly now: DateTime.Zoned | null }

const LINKS = { terms: `${SITE_ORIGIN}/terms`, privacy: `${SITE_ORIGIN}/privacy` }

/** The ways in other than the one on screen. */
const OtherWays = (h: H, model: SignInModel) =>
  Stack(h, { gap: 2 }).children(
    Text(h, { role: "small", tone: "muted" }).children("Mail on another device?"),
    Row(h, { gap: 3, wrap: true }).children(
      model.step !== "email" &&
        model.step !== "check" &&
        Pressable(h, { label: "Email me a link", emphasis: "bare", onPress: SignInMessage.PressedEmail() }),
      model.step !== "device" &&
        Pressable(h, { label: "Show a code", emphasis: "bare", onPress: SignInMessage.PressedDevice() }),
      model.step !== "token" &&
        Pressable(h, { label: "Paste a token", emphasis: "bare", onPress: SignInMessage.PressedToken() })
    )
  )

const Device = (h: H, model: SignInModel) => {
  const { device } = model
  if (device.grant === null) {
    return device.state === "Failed"
      ? Notice(h, {
          text: "A code couldn't be made.",
          detail: "Check your connection and try again.",
          action: { label: "Try again", onPress: SignInMessage.PressedRestart() }
        })
      : Text(h, { tone: "quiet" }).children("Asking the tutor for a code")
  }
  return DeviceCode(h, {
    key: "device",
    side: "show",
    code: device.grant.user_code,
    address: shortAddress(device.grant.verification_uri),
    copied: device.copied,
    onCopy: SignInMessage.PressedShare(),
    onRestart: SignInMessage.PressedRestart(),
    state: { _tag: device.state === "Approved" ? "Approved" : device.state === "Waiting" ? "Waiting" : "Expired" }
  })
}

const Token = (h: H, model: SignInModel) => {
  const typed = Redacted.value(model.token).trim()
  const ready = looksLikeBearer(typed) && !model.checkingToken
  return Stack(h, { gap: 4 }).children(
    Text(h, { tone: "quiet" }).children(
      "On the web, open Settings, then Tokens, and mint one for this phone. Paste it here."
    ),
    SecretField(h, {
      key: "token",
      label: "Personal token",
      value: model.token,
      placeholder: "stp_",
      error: model.tokenProblem === null ? undefined : tokenWords[model.tokenProblem],
      disabled: model.checkingToken,
      onUpdate: (token) => SignInMessage.TypedToken({ token })
    }),
    Pressable(h, {
      label: model.checkingToken ? "Checking the token" : "Sign in with this token",
      emphasis: "primary",
      disabled: !ready,
      onPress: SignInMessage.PressedUseToken()
    })
  )
}

const Step = (h: H, model: SignInModel, now: DateTime.Zoned) => {
  switch (model.step) {
    case "age":
      return AgeGate(h, {
        key: "age",
        state: model.age,
        value: model.birth,
        minAge: MIN_AGE,
        onType: (value) => SignInMessage.TypedBirth({ value }),
        onContinue: SignInMessage.PressedContinue()
      })
    case "email":
      return SignInForm(h, {
        key: "sign-in",
        form: "page",
        state: model.link,
        email: model.email,
        now,
        links: LINKS,
        onType: (email) => SignInMessage.TypedEmail({ email }),
        onSubmit: SignInMessage.PressedSend()
      })
    case "check":
      return CheckEmail(h, {
        email: model.email.trim(),
        state: model.waiting,
        now,
        onResend: SignInMessage.PressedResend(),
        onChangeEmail: SignInMessage.PressedChangeEmail()
      })
    case "device":
      return Device(h, model)
    case "token":
      return Token(h, model)
  }
}

/** The whole screen: no tab bar, no back, the step in a scroll that keeps the keyboard's taps. */
export const SignInView = (h: H, model: SignInModel, { expired, now }: Props) =>
  h.scroll
    .style({ flex: 1, backgroundColor: color.ground })
    .props({ keyboardShouldPersistTaps: "handled", contentInsetAdjustmentBehavior: "automatic" })
    .children(
      SafeArea(kitHelper(h)).children(
        Stack(h, { gap: 8 })
          .style({ paddingHorizontal: space[5], paddingTop: space[8], paddingBottom: space[12] })
          .children(
            expired && Notice(h, { text: "Your sign-in ran out.", detail: "Sign in again to pick up where you were." }),
            now !== null && Step(h, model, now),
            model.kept === "used" &&
              model.step === "email" &&
              Pressable(h, {
                label: "Someone else signing in? Give your date of birth",
                emphasis: "bare",
                onPress: SignInMessage.PressedAgeAgain()
              }),
            model.age._tag === "Passed" && OtherWays(h, model)
          )
      )
    )
