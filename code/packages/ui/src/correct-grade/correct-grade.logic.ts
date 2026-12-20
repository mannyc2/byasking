/**
 * The learner changes a grade the agent gave. It applies at once, shows as theirs beside the agent's, and the level
 * is worked out again. Learners never rate their own recall: this only corrects a grade.
 */
import type { Choice, PressableOptions, TextFieldOptions } from "@tutor/design-system/options"
import { type Agent, Outcome } from "@tutor/domain"
import type { DateTime } from "effect"
import { asLabel } from "../words.logic.ts"

export interface GradeDraft {
  /** `null` until one is picked. */
  readonly outcome: Outcome | null
  readonly reason: string
}

export type CorrectGradeState =
  | { readonly _tag: "Idle" }
  | { readonly _tag: "Editing"; readonly draft: GradeDraft }
  | { readonly _tag: "Saving"; readonly draft: GradeDraft }
  /** Undo stays until the next change, with no timer. */
  | { readonly _tag: "Corrected"; readonly to: Outcome; readonly at: DateTime.DateTime }
  | { readonly _tag: "Undone" }
  | { readonly _tag: "Failed"; readonly draft: GradeDraft; readonly error: string }

export interface GradeOriginal {
  readonly outcome: Outcome
  readonly by: Agent
  readonly at: DateTime.DateTime
}

export interface CorrectGradeOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** `inline` opens under the check. `sheet` opens over the page, for a phone. */
  readonly form?: "inline" | "sheet"
  /** The learner's time now, in their zone. */
  readonly now: DateTime.Zoned
  readonly original: GradeOriginal
  readonly state: CorrectGradeState
  readonly onEdit: M
  readonly onPick: (outcome: Outcome) => M
  readonly onReason: (reason: string) => M
  readonly onSave: M
  readonly onCancel: M
  readonly onUndo: M
}

const inside: Record<Outcome, string> = { correct: "correct", partial: "partly right", wrong: "wrong" }

/** A grade inside a sentence: "partly right". */
export const gradeInside = (outcome: Outcome): string => inside[outcome]

const detail: Record<Outcome, string> = {
  correct: "What you said was right.",
  partial: "Some of what you said was right.",
  wrong: "What you said wasn't right."
}

export const gradeChoices: ReadonlyArray<Choice<Outcome>> = Outcome.literals.map((value) => ({
  value,
  label: asLabel(inside[value]),
  detail: detail[value]
}))

/** The draft, in the states that have one. */
export const gradeDraft = (state: CorrectGradeState): GradeDraft | undefined =>
  state._tag === "Editing" || state._tag === "Saving" || state._tag === "Failed" ? state.draft : undefined

/** Something new is picked, and it isn't on its way yet. */
export const canSaveGrade = (o: Pick<CorrectGradeOptions<unknown>, "original" | "state">): boolean => {
  const draft = gradeDraft(o.state)
  return (
    o.state._tag !== "Saving" && draft !== undefined && draft.outcome !== null && draft.outcome !== o.original.outcome
  )
}

export const gradeForm = <M>(
  o: CorrectGradeOptions<M>,
  draft: GradeDraft
): {
  readonly reason: TextFieldOptions<M>
  readonly save: PressableOptions<M>
  readonly cancel: PressableOptions<M>
} => {
  const saving = o.state._tag === "Saving"
  const ready = canSaveGrade(o)
  return {
    reason: {
      key: `${o.key}:reason`,
      label: "Why, if you'd like to say",
      hint: "The tutor reads this in your next session.",
      value: draft.reason,
      multiline: true,
      disabled: saving,
      onUpdate: o.onReason
    },
    save: {
      label: saving ? "Saving" : "Save the change",
      emphasis: "primary",
      disabled: saving || !ready,
      ...(ready ? { onPress: o.onSave } : {})
    },
    cancel: { label: "Cancel", emphasis: "bare", disabled: saving, onPress: o.onCancel }
  }
}

/** What screen readers hear as it changes. */
export const gradeAnnouncement = <M>(o: Pick<CorrectGradeOptions<M>, "state" | "original">): string => {
  switch (o.state._tag) {
    case "Saving":
      return "Saving"
    case "Corrected":
      return `Changed to ${inside[o.state.to]}. Your level is worked out again.`
    case "Undone":
      return `Back to the tutor's grade, ${inside[o.original.outcome]}.`
    case "Failed":
      return o.state.error
    default:
      return ""
  }
}
