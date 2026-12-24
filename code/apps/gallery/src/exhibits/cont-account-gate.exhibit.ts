/** Two checks before going on: a birth date before an account, and a fresh sign-in before anything that can't be taken back. */
import { type AgeGateOptions, checkAge, type StepUpPromptOptions, type StepUpState } from "@tutor/ui/account/logic"
import * as IosAccount from "@tutor/ui/account/native"
import { AgeGate, StepUpPrompt } from "@tutor/ui/account/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawn, drawnBehind } from "../core/draw.ts"
import { EMAIL, now } from "./samples.ts"

/** What each state has typed: nothing at first, since the field never guesses. */
const birthDates: Record<string, string> = {
  empty: "",
  typed: "2009-04-17",
  problem: "2031-01-01",
  passed: "2009-04-17",
  blocked: "2015-06-02"
}

/** The state Continue leads to, from what checking the date finds. */
const outcome = { Invalid: "problem", Passed: "passed", Blocked: "blocked" } as const

const ageGate = (ctx: Ctx): AgeGateOptions<Sync> => {
  const value = birthDates[ctx.state] ?? ""
  const minAge = Number(ctx.option("minAge", ["13", "16"]))
  const check = checkAge({ value, now, minAge })
  // Until Continue is pressed the gate only asks. After it, the state shows what the check found.
  const asking = ctx.state !== outcome[check._tag]
  return {
    key: ctx.key("age"),
    state: asking ? { _tag: "Asking" } : check._tag === "Invalid" ? { _tag: "Asking", problem: check.problem } : check,
    value,
    minAge,
    onType: (typed) => ctx.to(typed.trim() === "" ? "empty" : "typed"),
    onContinue: ctx.to(outcome[check._tag])
  }
}

export const contAccountAgeGateExhibit = defineExhibit({
  id: "cont-account-age-gate",
  title: "AgeGate",
  group: "Screens",
  summary:
    "Asks for a birth date before an account is made, starting empty every time, and says plainly when it's too soon.",
  code: ["AgeGate(h, { key, state, value, minAge: minimumAges.eu, onType, onContinue })"],
  variants: [axis("minAge", "Youngest allowed", { "13": "13, as in the US", "16": "16, as in much of the EU" })],
  states: {
    empty: ["Empty", "Nothing filled in, and Continue waits."],
    typed: ["Typed", "A whole date, ready to check."],
    problem: ["Can't be right", "A date that hasn't come yet, said under the field."],
    passed: ["Old enough", "The account can be made."],
    blocked: ["Too young", "Says so kindly, and keeps nothing."]
  },
  mcp: false,
  defaultViewport: "phone",
  ...drawn(AgeGate<Sync>, IosAccount.AgeGate, ageGate)
})

const stepUpStates: Record<string, StepUpState> = {
  idle: { _tag: "Idle" },
  sending: { _tag: "Sending" },
  sent: { _tag: "Sent" },
  failed: { _tag: "Failed", message: "The mail didn't go. Try again in a minute." }
}

const stepUp = (ctx: Ctx): StepUpPromptOptions<Sync> => ({
  key: ctx.key("step-up"),
  form: ctx.option("form", ["dialog", "page"]),
  open: ctx.state !== "closed",
  reason: ctx.option("reason", ["delete", "manage", "token"]),
  email: EMAIL,
  state: stepUpStates[ctx.state] ?? { _tag: "Idle" },
  onSend: ctx.to("sending"),
  onClose: ctx.to("closed")
})

/** The page stands by itself. The dialog comes after a button. */
const alone = drawn(StepUpPrompt<Sync>, IosAccount.StepUpPrompt, stepUp)
const behind = drawnBehind(
  (ctx) => ({ label: "Delete account", onPress: ctx.to("idle") }),
  StepUpPrompt<Sync>,
  IosAccount.StepUpPrompt,
  stepUp
)
const formOf = (ctx: Ctx) => (ctx.variants["form"] === "page" ? alone : behind)

export const contAccountStepUpExhibit = defineExhibit({
  id: "cont-account-step-up",
  title: "StepUpPrompt",
  group: "Components",
  summary:
    "Before anything that can't be taken back, a fresh sign-in by email, so someone else at the computer can't do it.",
  code: ["StepUpPrompt(h, { key, form, open, reason, email, state, onSend, onClose })"],
  variants: [
    axis("reason", "Asked by", {
      delete: "Deleting the account",
      manage: "An agent asking to manage",
      token: "Making a token"
    }),
    axis("form", "Form", { dialog: "Over the page", page: "A page of its own" })
  ],
  states: {
    idle: ["Asking", "Why it asks, and where the link goes."],
    sending: ["Sending", "The button rests while the link goes out."],
    sent: ["Sent", "Says to open the link, then come back."],
    failed: ["Failed", "What went wrong, and a way to try again."],
    closed: ["Closed", "What was pressed to get here."]
  },
  mcp: false,
  defaultViewport: "phone",
  coversPage: true,
  renderWeb: (h, ctx) => formOf(ctx).renderWeb(h, ctx),
  renderNative: (h, ctx) => formOf(ctx).renderNative(h, ctx)
})
