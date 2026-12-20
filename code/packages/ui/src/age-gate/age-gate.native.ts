import type { Native } from "@effect/ui-native"
import { Heading, Pressable, Stack, Text, TextField } from "@tutor/design-system/native"
import { ageGateWords, type AgeGateOptions, birthDateHint, continueButton } from "./age-gate.logic.ts"
import { Status } from "../sign-in-form/status.native.ts"

/** iOS has no date field of ours until its Swift module lands, so the date is typed, and checked as the web's is. */
export const AgeGate = <M>(h: Native.Tags<M>, o: AgeGateOptions<M>) => {
  const { body, title } = ageGateWords(o)
  const asking = o.state._tag === "Asking"
  const submit = continueButton(o)
  return Stack(h, { gap: 5 }).children(
    Stack(h, { gap: 2 }).children(Heading(h, 1).children(title), Text(h, { tone: "quiet" }).children(body)),
    asking &&
      TextField(h, {
        key: `${o.key}:birth`,
        label: "Date of birth",
        hint: birthDateHint,
        value: o.value,
        error: o.state._tag === "Asking" ? o.state.problem : undefined,
        onUpdate: o.onType,
        onSubmit: () => (submit.disabled === true ? undefined : o.onContinue)
      }),
    asking && Pressable(h, submit),
    Status(h, `${o.key}:status`, { text: asking ? "" : `${title}. ${body}` })
  )
}
