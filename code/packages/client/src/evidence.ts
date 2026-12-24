/** The checks behind a skill's level, with a way to change a grade or take one out: all but the view. */
import type { ApiFailed } from "@tutor/core/client"
import { CourseId, EventId, Outcome, SkillId } from "@tutor/domain"
import { currentId, Regraded, regrade, withRegraded } from "@tutor/ui/dashboard/logic"
import { type DateTime, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import type { SkillHistory } from "@tutor/core/views"
import { CorrectGrade, VoidCheck } from "./courses.ts"
import { GetSkillHistory } from "./reads.ts"
import { evidenceOf } from "./skill.ts"

const Draft = Schema.Struct({ outcome: Schema.NullOr(Outcome), reason: Schema.String })
type Draft = typeof Draft.Type

const GradeState = Schema.TaggedUnion({
  Idle: {},
  Editing: { draft: Draft },
  Saving: { draft: Draft },
  Corrected: { to: Outcome, at: Schema.DateTimeUtc },
  Undone: {},
  Failed: { draft: Draft, error: Schema.String }
})

export const EvidenceMessage = UiSchema.TaggedEnum({
  OpenedMenu: { check: Schema.String, open: Schema.Boolean },
  PickedAction: { check: Schema.String, action: Schema.Literals(["change", "remove"]) },
  OpenedDetails: { check: Schema.String, open: Schema.Boolean },
  ConfirmedRemove: {},
  ClosedRemove: {},
  Removed: {},
  FailedRemove: { error: Schema.String },
  PressedEdit: {},
  PickedGrade: { outcome: Outcome },
  TypedReason: { reason: Schema.String },
  PressedSave: {},
  PressedCancel: {},
  PressedUndo: {},
  Corrected: { checkId: Schema.String, to: Outcome, at: Schema.DateTimeUtc },
  FailedCorrect: { error: Schema.String }
})
const EvidenceModel = Schema.Struct({
  menuOpen: Schema.NullOr(Schema.String),
  detailsOpen: Schema.NullOr(Schema.String),
  removing: Schema.NullOr(
    Schema.Struct({ check: Schema.String, working: Schema.Boolean, error: Schema.NullOr(Schema.String) })
  ),
  /** The check whose grade is being changed, and how far that has got. */
  grading: Schema.NullOr(Schema.Struct({ check: Schema.String, state: GradeState })),
  /** Grades the learner changed while the screen was open. */
  regraded: Regraded
})

const EvidenceDefinition = Component.define({
  name: "SkillEvidence",
  props: Schema.Struct({ courseId: CourseId, skillId: SkillId, skill: Schema.String, now: Schema.DateTimeZoned }),
  model: EvidenceModel,
  message: EvidenceMessage,
  queries: {
    history: { query: GetSkillHistory, args: ({ props }) => ({ courseId: props.courseId, skillId: props.skillId }) }
  }
})

const drafted = (state: typeof GradeState.Type | undefined): Draft =>
  state !== undefined && "draft" in state ? state.draft : { outcome: null, reason: "" }

/** The reason an undo carries, so the answer knows it put the agent's grade back. */
const UNDO = "Undone by the learner"

/** A grade picked or a reason typed. */
const editDraft = EvidenceDefinition.update(($, message) => {
  const grading = $.model.grading
  if (grading === null || grading.state._tag === "Saving") return $.model
  const change =
    message._tag === "PickedGrade"
      ? { outcome: message.outcome }
      : message._tag === "TypedReason"
        ? { reason: message.reason }
        : {}
  const draft = { ...drafted(grading.state), ...change }
  return $.evolve({ grading: { ...grading, state: GradeState.cases.Editing.make({ draft }) } })
})

/** Why a grade wasn't "changed" or "removed". */
type FailedWords = (error: ApiFailed, what: string) => string

/** Saves the draft, or on Undo puts the agent's grade back. */
const saveWith = (failedWords: FailedWords) =>
  EvidenceDefinition.update(($, message) => {
    const undo = message._tag === "PressedUndo"
    const grading = $.model.grading
    if (grading === null || grading.state._tag === "Saving") return $.model
    const history = $.queries.history
    const original = Option.getOrUndefined(AsyncResult.value(history))?.checks.find(
      ({ checkId }) => checkId === grading.check
    )?.outcome
    const draft = !undo ? drafted(grading.state) : { outcome: original ?? null, reason: UNDO }
    if (draft.outcome === null) return $.model
    const { courseId, skillId } = $.props
    const checkId = EventId.make(currentId($.model.regraded, grading.check))
    const args = { courseId, skillId, checkId, outcome: draft.outcome, reason: draft.reason }
    return $.evolve({ grading: { ...grading, state: GradeState.cases.Saving.make({ draft }) } }).run(
      CorrectGrade.make(args).pipe(
        Command.match({
          onSuccess: (corrected) => EvidenceMessage.Corrected(corrected),
          onFailure: (error) => EvidenceMessage.FailedCorrect({ error: failedWords(error, "changed") })
        })
      )
    )
  })

/** `failedWords` says why a change didn't go through, as the host puts it. */
export const evidenceLogic = (failedWords: FailedWords) =>
  EvidenceDefinition.logic({
    init: () => ({ menuOpen: null, detailsOpen: null, removing: null, grading: null, regraded: {} }),
    update: {
      OpenedMenu: ($, { check, open }) => $.evolve({ menuOpen: open ? check : null }),
      OpenedDetails: ($, { check, open }) => $.evolve({ detailsOpen: open ? check : null }),
      PickedAction: ($, { action, check }) =>
        action === "remove"
          ? $.evolve({ menuOpen: null, removing: { check, working: false, error: null } })
          : $.evolve({
              menuOpen: null,
              grading: { check, state: GradeState.cases.Editing.make({ draft: drafted(undefined) }) }
            }),
      ConfirmedRemove: ($) => {
        const removing = $.model.removing
        if (removing === null || removing.working) return $.model
        const { courseId, skillId } = $.props
        return $.evolve({ removing: { ...removing, working: true, error: null } }).run(
          VoidCheck.make({
            courseId,
            skillId,
            checkId: EventId.make(currentId($.model.regraded, removing.check))
          }).pipe(
            Command.match({
              onSuccess: () => EvidenceMessage.Removed(),
              onFailure: (error) => EvidenceMessage.FailedRemove({ error: failedWords(error, "removed") })
            })
          )
        )
      },
      ClosedRemove: ($) => ($.model.removing?.working === true ? $.model : $.evolve({ removing: null })),
      Removed: ($) => $.evolve({ removing: null }),
      FailedRemove: ($, { error }) =>
        $.model.removing === null ? $.model : $.evolve({ removing: { ...$.model.removing, working: false, error } }),
      // After a failed save, the form opens again on what was drafted.
      PressedEdit: ($) => {
        const grading = $.model.grading
        if (grading === null) return $.model
        const draft = drafted(grading.state._tag === "Failed" ? grading.state : undefined)
        return $.evolve({ grading: { ...grading, state: GradeState.cases.Editing.make({ draft }) } })
      },
      PickedGrade: editDraft,
      TypedReason: editDraft,
      PressedSave: saveWith(failedWords),
      PressedCancel: ($) => $.evolve({ grading: null }),
      PressedUndo: saveWith(failedWords),
      Corrected: ($, { at, checkId, to }) => {
        const grading = $.model.grading
        if (grading === null) return $.model
        const undoing = grading.state._tag === "Saving" && grading.state.draft.reason === UNDO
        return $.evolve({
          grading: {
            ...grading,
            state: undoing ? GradeState.cases.Undone.make({}) : GradeState.cases.Corrected.make({ to, at })
          },
          regraded: regrade($.model.regraded, grading.check, checkId, undoing ? null : { to, at })
        })
      },
      FailedCorrect: ($, { error }) =>
        $.model.grading === null
          ? $.model
          : $.evolve({
              grading: {
                ...$.model.grading,
                state: GradeState.cases.Failed.make({ draft: drafted($.model.grading.state), error })
              }
            })
    }
  })

/** The list, and the grade form when one is open, as the props of the parts that draw them. */
export const evidenceParts = (
  model: typeof EvidenceModel.Type,
  { now, skill }: { readonly now: DateTime.Zoned; readonly skill: string },
  result: AsyncResult.AsyncResult<SkillHistory, unknown>
) => {
  const history = Option.getOrUndefined(AsyncResult.value(result))
  const checks = history === undefined ? [] : withRegraded(evidenceOf(history), model.regraded)
  const { grading, removing } = model
  const original = checks.find((check) => check.key === grading?.check)
  return {
    /** Read, and there are none. */
    empty: history !== undefined && checks.length === 0,
    list: {
      key: "evidence",
      now,
      label: `Checks of ${skill}`,
      checks,
      loading: history === undefined,
      menuOpen: model.menuOpen,
      onMenu: (check: string, open: boolean) => EvidenceMessage.OpenedMenu({ check, open }),
      onPick: (check: string, action: "change" | "remove") => EvidenceMessage.PickedAction({ check, action }),
      detailsOpen: model.detailsOpen,
      onDetails: (check: string, open: boolean) => EvidenceMessage.OpenedDetails({ check, open }),
      confirming:
        removing === null
          ? undefined
          : {
              check: removing.check,
              working: removing.working,
              error: removing.error ?? undefined,
              onConfirm: EvidenceMessage.ConfirmedRemove(),
              onClose: EvidenceMessage.ClosedRemove()
            }
    },
    form:
      grading === null || original === undefined
        ? undefined
        : {
            key: `grade:${grading.check}`,
            now,
            original: { outcome: original.outcome, by: original.by, at: original.at },
            state: grading.state,
            onEdit: EvidenceMessage.PressedEdit(),
            onPick: (outcome: Outcome) => EvidenceMessage.PickedGrade({ outcome }),
            onReason: (reason: string) => EvidenceMessage.TypedReason({ reason }),
            onSave: EvidenceMessage.PressedSave(),
            onCancel: EvidenceMessage.PressedCancel(),
            onUndo: EvidenceMessage.PressedUndo()
          }
  }
}

export const NO_CHECKS = {
  title: "No checks yet",
  level: 3,
  body: "Each question your agent asks about this skill shows here, with its grade."
} as const
