import "@tutor/ui/dashboard.css"
import type { CorrectGradeOptions, CorrectGradeState, GradeDraft } from "@tutor/ui/dashboard/logic"
import * as IosUi from "@tutor/ui/dashboard/native"
import { CorrectGrade } from "@tutor/ui/dashboard/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"
import { inTime, now } from "./samples.ts"

const picked: GradeDraft = { outcome: "correct", reason: "I said the boy doubles the side, which is his mistake." }

const stateOf = (state: string): CorrectGradeState => {
  switch (state) {
    case "editing":
      return { _tag: "Editing", draft: { outcome: null, reason: "" } }
    case "picked":
      return { _tag: "Editing", draft: picked }
    case "saving":
      return { _tag: "Saving", draft: picked }
    case "failed":
      return { _tag: "Failed", draft: picked, error: "Couldn't save the change. Check your connection and try again." }
    case "corrected":
      return { _tag: "Corrected", to: "correct", at: inTime({ minutes: -1 }) }
    case "undone":
      return { _tag: "Undone" }
    default:
      return { _tag: "Idle" }
  }
}

const grade = <M>(ctx: RenderContext<M>): CorrectGradeOptions<M> => ({
  key: `grade:${ctx.instance}`,
  form: variantValue(ctx.variants, "form", "inline") === "sheet" ? "sheet" : "inline",
  now,
  original: { outcome: "wrong", by: "claude_code", at: inTime({ hours: -3 }) },
  state: stateOf(ctx.state),
  onEdit: ctx.onSync({ state: "editing" }),
  onPick: () => ctx.onSync({ state: "picked" }),
  onReason: () => ctx.onSync({ state: "picked" }),
  onSave: ctx.onSync({ state: "saving" }),
  onCancel: ctx.onSync({ state: "idle" }),
  onUndo: ctx.onSync({ state: "undone" })
})

export const correctGradeExhibit = defineExhibit({
  id: "correct-grade",
  title: "CorrectGrade",
  group: "Components",
  kind: "component",
  summary: "The learner changes the agent's grade. It applies at once, as their own, with Undo until the next change.",
  code: [
    'CorrectGrade(h, { key, form: "sheet", now, original, state, onEdit, onPick, onReason, onSave, onCancel, onUndo })'
  ],
  variants: [
    {
      key: "form",
      label: "Opens",
      defaultValue: "inline",
      options: [
        { value: "inline", label: "Under the check" },
        { value: "sheet", label: "In a sheet" }
      ]
    }
  ],
  states: [
    { id: "idle", label: "As graded", description: "The agent's grade in its signal's form." },
    { id: "editing", label: "Changing", description: "Save waits for a different grade." },
    { id: "picked", label: "Picked", description: "A new grade and the reason, which is optional." },
    { id: "saving", label: "Saving", description: "Nothing can change until it's saved." },
    { id: "failed", label: "Not saved", description: "The draft stays, with what went wrong." },
    {
      id: "corrected",
      label: "Changed",
      description: "The learner's grade dashed as their own, the agent's beside it, and Undo."
    },
    { id: "undone", label: "Undone", description: "Back to the agent's grade." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "phone",
  coversPage: true,
  variantState: "editing",
  renderWeb: (h, ctx) => CorrectGrade(h, grade(ctx)),
  renderNative: (h, ctx) => IosUi.CorrectGrade(h, grade(ctx))
})
