import { space } from "@tutor/design-system/tokens"
import type { Kit } from "../kit/kit.ts"
import { outcomeSignal } from "../evidence-list/evidence-list.logic.ts"
import { agentNames } from "../provenance/provenance.logic.ts"
import {
  type CorrectGradeOptions,
  type GradeDraft,
  gradeAnnouncement,
  gradeChoices,
  gradeDraft,
  gradeForm,
  gradeInside
} from "./correct-grade.logic.ts"

/** "Claude Code graded this wrong.", with the grade in its signal's form. */
const Original = <M>(Ui: Kit<M>, { original }: CorrectGradeOptions<M>) => {
  const signal = outcomeSignal(original.outcome)
  const grade = gradeInside(original.outcome)
  return Ui.Text({ tone: "quiet" }).children(
    `${agentNames[original.by]} graded this `,
    signal === undefined ? grade : Ui.Mark(signal).children(grade),
    "."
  )
}

const Form = <M>(Ui: Kit<M>, o: CorrectGradeOptions<M>, draft: GradeDraft) => {
  const { cancel, reason, save } = gradeForm(o, draft)
  const form = Ui.Stack({ gap: 5, align: "stretch" }).children(
    Ui.ChoiceGroup({
      key: `${o.key}:grade`,
      label: "What should the grade be?",
      ...(Ui.surface !== "tui" && { layout: "segmented" }),
      value: draft.outcome,
      choices: gradeChoices,
      disabled: o.state._tag === "Saving",
      onPick: o.onPick
    }),
    Ui.TextField(reason),
    o.state._tag === "Failed" && Ui.StatusLine({ words: o.state.error, silent: true }),
    Ui.Row({ gap: 2, justify: Ui.surface === "tui" ? "start" : "end", wrap: true }).children(
      Ui.Pressable(cancel),
      Ui.Pressable(save)
    )
  )
  return Ui.look(form, { web: "c-grade-form" })
}

/** What it shows when the form isn't open. */
const Settled = <M>(Ui: Kit<M>, o: CorrectGradeOptions<M>) => {
  if (o.state._tag !== "Corrected") {
    const change = Ui.Pressable({ label: "Change this grade", emphasis: "bare", size: "small", onPress: o.onEdit })
    return Ui.Stack({ gap: 1, align: "start" }).children(
      Original(Ui, o),
      o.state._tag === "Undone" &&
        Ui.Text({ role: "small", tone: "quiet" }).children("You went back to the tutor's grade."),
      // A bare button has room round its words for the finger. Here the words line up with the sentence above.
      Ui.look(change, { web: "c-grade-change", native: { marginLeft: -space[2] } })
    )
  }
  const undo = Ui.Pressable({ label: "Undo", emphasis: "bare", size: "small", onPress: o.onUndo })
  return Ui.Stack({ gap: 1, align: "start" }).children(
    Ui.Text().children("You changed this to ", Ui.Mark({ state: "own" }).children(gradeInside(o.state.to)), "."),
    Ui.Row({
      gap: Ui.surface === "tui" ? 4 : 3,
      wrap: true,
      align: Ui.surface === "web" ? "baseline" : "center"
    }).children(
      Ui.Span({ role: "small", tone: "muted" }).children(
        `${agentNames[o.original.by]} said ${gradeInside(o.original.outcome)}`
      ),
      Ui.look(undo, { web: "c-grade-change" })
    )
  )
}

/** Changing the agent's grade, under the check or in a sheet. It applies at once, and Undo stays until the next change. */
export const CorrectGrade = <M>(Ui: Kit<M>, o: CorrectGradeOptions<M>) => {
  const draft = gradeDraft(o.state)
  const announce = Ui.Announce({ text: gradeAnnouncement(o) })
  if (draft === undefined) return Ui.Stack().children(Settled(Ui, o), announce)
  const form = Form(Ui, o, draft)
  if (o.form !== "sheet") {
    return Ui.Stack({ gap: 3 }).children(Original(Ui, o), Ui.Panel({ label: "Change this grade" }, form), announce)
  }
  return Ui.Stack().children(
    Original(Ui, o),
    Ui.Sheet({ key: `${o.key}:sheet`, open: true, title: "Change this grade", onClose: o.onCancel }, form),
    announce
  )
}
