import type { Content, ScreenKit } from "../kit/kit.ts"
import { ageGateWords, type AgeGateOptions, birthDateHint, continueButton } from "./age-gate.logic.ts"

const TypedDate = <M>(Ui: ScreenKit<M>, o: AgeGateOptions<M>) =>
  Ui.TextField({
    key: `${o.key}:birth`,
    label: "Date of birth",
    hint: birthDateHint,
    value: o.value,
    error: o.state._tag === "Asking" ? o.state.problem : undefined,
    onUpdate: o.onType,
    onSubmit: () => (continueButton(o).disabled === true ? undefined : o.onContinue)
  })

/** The web has a date field. iOS has none of ours until its Swift module lands, so the date is typed, and checked alike. */
export const AgeGate = <M>(Ui: ScreenKit<M>, o: AgeGateOptions<M>, date: Content<M> = TypedDate(Ui, o)) => {
  const { body, title } = ageGateWords(o)
  const asking = o.state._tag === "Asking"
  return Ui.AuthCard(
    { icon: "user", title, lead: body },
    Ui.Stack({ gap: 4 }).children(
      asking && date,
      asking && Ui.MainButton(continueButton(o)),
      Ui.Announce({ key: `${o.key}:status`, text: asking ? "" : `${title}. ${body}` })
    )
  )
}
