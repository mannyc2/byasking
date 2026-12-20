/** Two checks before going on: a birth date before an account, and a fresh sign-in before anything that can't be taken back. */
import * as Ios from "@tutor/design-system/native"
import { Pressable, Row } from "@tutor/design-system/web"
import { type AgeGateOptions, checkAge, type StepUpPromptOptions, type StepUpState } from "@tutor/ui/account/logic"
import * as IosAccount from "@tutor/ui/account/native"
import { AgeGate, StepUpPrompt } from "@tutor/ui/account/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"
import { axis, EMAIL, surfaces, to, variantOf } from "./cont-account-shared.exhibit.ts"
import { now } from "./samples.ts"

/** What each state has typed: nothing at first, since the field never guesses. */
const birthDates: Record<string, string> = {
  empty: "",
  typed: "2009-04-17",
  problem: "2031-01-01",
  passed: "2009-04-17",
  blocked: "2015-06-02"
}

const minAgeOf = <M>(ctx: RenderContext<M>): number => (variantOf(ctx, "minAge", ["13", "16"], "13") === "16" ? 16 : 13)

/** The state Continue leads to, from what checking the date finds. */
const outcome = { Invalid: "problem", Passed: "passed", Blocked: "blocked" } as const

const ageGate = <M>(ctx: RenderContext<M>): AgeGateOptions<M> => {
  const value = birthDates[ctx.state] ?? ""
  const minAge = minAgeOf(ctx)
  const check = checkAge({ value, now, minAge })
  // Until Continue is pressed the gate only asks. After it, the state shows what the check found.
  const asking = ctx.state !== outcome[check._tag]
  return {
    key: `age:${ctx.instance}`,
    state: asking ? { _tag: "Asking" } : check._tag === "Invalid" ? { _tag: "Asking", problem: check.problem } : check,
    value,
    minAge,
    onType: (typed) => to(ctx, typed.trim() === "" ? "empty" : "typed"),
    onContinue: to(ctx, outcome[check._tag])
  }
}

export const contAccountAgeGateExhibit = defineExhibit({
  id: "cont-account-age-gate",
  title: "AgeGate",
  group: "Screens",
  kind: "screen",
  summary:
    "Asks for a birth date before an account is made, starting empty every time, and says plainly when it's too soon.",
  code: ["AgeGate(h, { key, state, value, minAge: minimumAges.eu, onType, onContinue })"],
  variants: [
    axis("minAge", "Youngest allowed", [
      ["13", "13, as in the US"],
      ["16", "16, as in much of the EU"]
    ])
  ],
  states: [
    { id: "empty", label: "Empty", description: "Nothing filled in, and Continue waits." },
    { id: "typed", label: "Typed", description: "A whole date, ready to check." },
    { id: "problem", label: "Can't be right", description: "A date that hasn't come yet, said under the field." },
    { id: "passed", label: "Old enough", description: "The account can be made." },
    { id: "blocked", label: "Too young", description: "Says so kindly, and keeps nothing." }
  ],
  surfaces,
  defaultViewport: "phone",
  renderWeb: (h, ctx) => AgeGate(h, ageGate(ctx)),
  renderNative: (h, ctx) => IosAccount.AgeGate(h, ageGate(ctx))
})

const stepUpStates: Record<string, StepUpState> = {
  idle: { _tag: "Idle" },
  sending: { _tag: "Sending" },
  sent: { _tag: "Sent" },
  failed: { _tag: "Failed", message: "The mail didn't go. Try again in a minute." }
}

const stepUp = <M>(ctx: RenderContext<M>): StepUpPromptOptions<M> => ({
  key: `step-up:${ctx.instance}`,
  form: variantOf(ctx, "form", ["dialog", "page"], "dialog"),
  open: ctx.state !== "closed",
  reason: variantOf(ctx, "reason", ["delete", "manage", "token"], "delete"),
  email: EMAIL,
  state: stepUpStates[ctx.state] ?? { _tag: "Idle" },
  onSend: to(ctx, "sending"),
  onClose: to(ctx, "closed")
})

const opener = <M>(ctx: RenderContext<M>) => ({ label: "Delete account", onPress: to(ctx, "idle") })

const isDialog = <M>(ctx: RenderContext<M>): boolean =>
  variantOf(ctx, "form", ["dialog", "page"], "dialog") === "dialog"

export const contAccountStepUpExhibit = defineExhibit({
  id: "cont-account-step-up",
  title: "StepUpPrompt",
  group: "Components",
  kind: "component",
  summary:
    "Before anything that can't be taken back, a fresh sign-in by email, so someone else at the computer can't do it.",
  code: ["StepUpPrompt(h, { key, form, open, reason, email, state, onSend, onClose })"],
  variants: [
    axis("reason", "Asked by", [
      ["delete", "Deleting the account"],
      ["manage", "An agent asking to manage"],
      ["token", "Making a token"]
    ]),
    axis("form", "Form", [
      ["dialog", "Over the page"],
      ["page", "A page of its own"]
    ])
  ],
  states: [
    { id: "idle", label: "Asking", description: "Why it asks, and where the link goes." },
    { id: "sending", label: "Sending", description: "The button rests while the link goes out." },
    { id: "sent", label: "Sent", description: "Says to open the link, then come back." },
    { id: "failed", label: "Failed", description: "What went wrong, and a way to try again." },
    { id: "closed", label: "Closed", description: "What was pressed to get here." }
  ],
  surfaces,
  defaultViewport: "phone",
  coversPage: true,
  renderWeb: (h, ctx) =>
    isDialog(ctx)
      ? Row(h).children(Pressable(h, opener(ctx)), StepUpPrompt(h, stepUp(ctx)))
      : StepUpPrompt(h, stepUp(ctx)),
  renderNative: (h, ctx) =>
    isDialog(ctx)
      ? Ios.Stack(h).children(Ios.Pressable(h, opener(ctx)), IosAccount.StepUpPrompt(h, stepUp(ctx)))
      : IosAccount.StepUpPrompt(h, stepUp(ctx))
})
