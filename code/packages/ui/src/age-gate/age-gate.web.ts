import { Announce, DateField, Heading, Pressable, Stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { ageGateWords, type AgeGateOptions, continueButton, fieldDate, fromFieldDate } from "./age-gate.logic.ts"

/** The browser's date field, empty until the learner types. Its placeholder shows the order their region uses. */
export const AgeGate = <M>(h: Html.H<M>, o: AgeGateOptions<M>) => {
  const { body, title } = ageGateWords(o)
  const asking = o.state._tag === "Asking"
  return Stack(h, { gap: 5 })
    .class("c-auth-form")
    .children(
      Stack(h, { gap: 2 }).children(Heading(h, 1).children(title), Text(h, { tone: "quiet" }).children(body)),
      asking &&
        DateField(h, {
          key: `${o.key}:birth`,
          label: "Date of birth",
          value: fieldDate(o.value),
          error: o.state._tag === "Asking" ? o.state.problem : undefined,
          onCommit: (date) => o.onType(fromFieldDate(date))
        }),
      asking && Pressable(h, continueButton(o)).class("c-auth-submit"),
      Announce(h, { text: asking ? "" : `${title}. ${body}` })
    )
}
