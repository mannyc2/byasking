import {
  Announce,
  ChoiceGroup,
  Icon,
  Mark,
  Pressable,
  Row,
  Sheet,
  Span,
  Stack,
  Text,
  TextField
} from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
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
const Original = <M>(h: Html.H<M>, { original }: CorrectGradeOptions<M>) => {
  const signal = outcomeSignal(original.outcome)
  const grade = gradeInside(original.outcome)
  return Text(h, { tone: "quiet" }).children(
    `${agentNames[original.by]} graded this `,
    signal === undefined ? grade : Mark(h, signal).children(grade),
    "."
  )
}

const Form = <M>(h: Html.H<M>, o: CorrectGradeOptions<M>, draft: GradeDraft) => {
  const { cancel, reason, save } = gradeForm(o, draft)
  const saving = o.state._tag === "Saving"
  return Stack(h, { gap: 5, align: "stretch" })
    .class("c-grade-form")
    .children(
      ChoiceGroup(h, {
        key: `${o.key}:grade`,
        label: "What should the grade be?",
        value: draft.outcome,
        choices: gradeChoices,
        disabled: saving,
        onPick: o.onPick
      }),
      TextField(h, reason),
      o.state._tag === "Failed" &&
        Row(h, { gap: 2, align: "start" })
          .attr("role", "alert")
          .children(Icon(h, { name: "notice" }), Text(h).children(o.state.error)),
      Row(h, { gap: 2, justify: "end", wrap: true }).children(Pressable(h, cancel), Pressable(h, save))
    )
}

const change = <M>(h: Html.H<M>, o: CorrectGradeOptions<M>) =>
  Pressable(h, { label: "Change this grade", emphasis: "bare", size: "small", onPress: o.onEdit }).class(
    "c-grade-change"
  )

/** What it shows when the form isn't open. */
const Settled = <M>(h: Html.H<M>, o: CorrectGradeOptions<M>) => {
  if (o.state._tag !== "Corrected") {
    return Stack(h, { gap: 1, align: "start" }).children(
      Original(h, o),
      o.state._tag === "Undone" &&
        Text(h, { role: "small", tone: "quiet" }).children("You went back to the tutor's grade."),
      change(h, o)
    )
  }
  return Stack(h, { gap: 1, align: "start" }).children(
    Text(h).children("You changed this to ", Mark(h, { state: "own" }).children(gradeInside(o.state.to)), "."),
    Row(h, { gap: 3, wrap: true, align: "baseline" }).children(
      Span(h, { role: "small", tone: "muted" }).children(
        `${agentNames[o.original.by]} said ${gradeInside(o.original.outcome)}`
      ),
      Pressable(h, { label: "Undo", emphasis: "bare", size: "small", onPress: o.onUndo }).class("c-grade-change")
    )
  )
}

/** Changing the agent's grade, under the check or in a sheet. It applies at once, and Undo stays until the next change. */
export const CorrectGrade = <M>(h: Html.H<M>, o: CorrectGradeOptions<M>) => {
  const draft = gradeDraft(o.state)
  const announce = Announce(h, { text: gradeAnnouncement(o) })
  if (draft === undefined) return Stack(h).children(Settled(h, o), announce)
  if (o.form !== "sheet") return Stack(h, { gap: 4 }).children(Original(h, o), Form(h, o, draft), announce)
  return Stack(h).children(
    Original(h, o),
    Sheet(h, { key: `${o.key}:sheet`, open: true, title: "Change this grade", onClose: o.onCancel }, Form(h, o, draft)),
    announce
  )
}
