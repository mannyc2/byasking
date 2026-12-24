import "@tutor/ui/dashboard.css"
import type { CorrectGradeState, GradeDraft } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { CorrectGrade } from "@tutor/ui/dashboard/web"
import { axis, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"
import { inTime, now } from "./samples.ts"

const picked: GradeDraft = { outcome: "correct", reason: "I said the boy doubles the side, which is his mistake." }

const states: Readonly<Record<string, CorrectGradeState>> = {
  editing: { _tag: "Editing", draft: { outcome: null, reason: "" } },
  picked: { _tag: "Editing", draft: picked },
  saving: { _tag: "Saving", draft: picked },
  failed: {
    _tag: "Failed",
    draft: picked,
    error: "Couldn't save the change. Check your connection and try again."
  },
  corrected: { _tag: "Corrected", to: "correct", at: inTime({ minutes: -1 }) },
  undone: { _tag: "Undone" }
}

export const correctGradeExhibit = defineExhibit({
  id: "correct-grade",
  title: "CorrectGrade",
  group: "Components",
  summary: "The learner changes the agent's grade. It applies at once, as their own, with Undo until the next change.",
  code: [
    'CorrectGrade(h, { key, form: "sheet", now, original, state, onEdit, onPick, onReason, onSave, onCancel, onUndo })'
  ],
  variants: [axis("form", "Opens", { inline: "Under the check", sheet: "In a sheet" })],
  states: {
    idle: ["As graded", "The agent's grade in its signal's form."],
    editing: ["Changing", "Save waits for a different grade."],
    picked: ["Picked", "A new grade and the reason, which is optional."],
    saving: ["Saving", "Nothing can change until it's saved."],
    failed: ["Not saved", "The draft stays, with what went wrong."],
    corrected: ["Changed", "The learner's grade dashed as their own, the agent's beside it, and Undo."],
    undone: ["Undone", "Back to the agent's grade."]
  },
  mcp: false,
  defaultViewport: "phone",
  coversPage: true,
  variantState: "editing",
  ...drawn(CorrectGrade<Sync>, IosUi.CorrectGrade, (ctx) => ({
    key: ctx.key("grade"),
    form: ctx.option("form", ["inline", "sheet"]),
    now,
    original: { outcome: "wrong", by: "claude_code", at: inTime({ hours: -3 }) } as const,
    state: states[ctx.state] ?? { _tag: "Idle" },
    onEdit: ctx.to("editing"),
    onPick: () => ctx.to("picked"),
    onReason: () => ctx.to("picked"),
    onSave: ctx.to("saving"),
    onCancel: ctx.to("idle"),
    onUndo: ctx.to("undone")
  }))
})
