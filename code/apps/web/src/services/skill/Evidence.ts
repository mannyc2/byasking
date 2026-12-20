import { Stack } from "@tutor/design-system/web"
import { CourseId, EventId, Outcome, SkillId } from "@tutor/domain"
import type { CheckStatus, EvidenceCheck } from "@tutor/ui/dashboard/logic"
import { CorrectGrade as CorrectGradeForm, EvidenceList } from "@tutor/ui/dashboard/web"
import { EmptyState } from "@tutor/ui/web"
import { Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import type { ApiFailed } from "../apiClient.ts"
import { notThereYet } from "../http.ts"
import { CorrectGrade, VoidCheck } from "../levels.ts"
import { GetSkillHistory, ReadsLive } from "../queries.ts"
import { evidenceOf } from "../skillView.ts"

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

const EvidenceMessage = UiSchema.TaggedEnum({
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
  Corrected: { to: Outcome, at: Schema.DateTimeUtc },
  FailedCorrect: { error: Schema.String }
})
type EvidenceMessage = typeof EvidenceMessage.Type

const EvidenceModel = Schema.Struct({
  menuOpen: Schema.NullOr(Schema.String),
  detailsOpen: Schema.NullOr(Schema.String),
  removing: Schema.NullOr(
    Schema.Struct({ check: Schema.String, working: Schema.Boolean, error: Schema.NullOr(Schema.String) })
  ),
  /** The check whose grade is being changed, and how far that has got. */
  grading: Schema.NullOr(Schema.Struct({ check: Schema.String, state: GradeState })),
  /** Grades the learner changed while the page was open. The record doesn't carry them back yet. */
  corrected: Schema.Record(Schema.String, Schema.Struct({ to: Outcome, at: Schema.DateTimeUtc }))
})

/** Why a change didn't go through, in words. Until the lifecycle lane's route is in, the server has no such page. */
const failedWords = ({ status }: ApiFailed, what: string) =>
  notThereYet(status)
    ? `Grades can't be ${what} here yet. Ask your agent to do it in your next session.`
    : `The grade couldn't be ${what}. Try again.`

const EvidenceDefinition = Html.component({
  name: "SkillEvidence",
  props: Schema.Struct({ courseId: CourseId, skillId: SkillId, skill: Schema.String, now: Schema.DateTimeZoned }),
  model: EvidenceModel,
  message: EvidenceMessage,
  queries: {
    history: { query: GetSkillHistory, args: ({ props }) => ({ courseId: props.courseId, skillId: props.skillId }) }
  }
})

/** The check the grade form is about, as the record has it. */
const checkOf = (checks: ReadonlyArray<EvidenceCheck>, key: string | undefined) =>
  checks.find((check) => check.key === key)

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

/** Saves the draft, or on Undo puts the agent's grade back. */
const save = EvidenceDefinition.update(($, message) => {
  const undo = message._tag === "PressedUndo"
  const grading = $.model.grading
  if (grading === null || grading.state._tag === "Saving") return $.model
  const history = $.queries.history
  const original = AsyncResult.isSuccess(history)
    ? history.value.checks.find(({ checkId }) => checkId === grading.check)?.outcome
    : undefined
  const draft = !undo ? drafted(grading.state) : { outcome: original ?? null, reason: UNDO }
  if (draft.outcome === null) return $.model
  const { courseId, skillId } = $.props
  const args = { courseId, skillId, checkId: EventId.make(grading.check), outcome: draft.outcome, reason: draft.reason }
  return $.evolve({ grading: { ...grading, state: GradeState.cases.Saving.make({ draft }) } }).run(
    CorrectGrade.make(args).pipe(
      Command.match({
        onSuccess: ({ at, to }) => EvidenceMessage.Corrected({ to, at }),
        onFailure: (error) => EvidenceMessage.FailedCorrect({ error: failedWords(error, "changed") })
      })
    )
  )
})

/** The checks behind a skill's level, with a way to change a grade or take one out. */
export const Evidence = EvidenceDefinition.make({
  init: () => ({ menuOpen: null, detailsOpen: null, removing: null, grading: null, corrected: {} }),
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
        VoidCheck.make({ courseId, skillId, checkId: EventId.make(removing.check) }).pipe(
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
    PressedEdit: ($) =>
      $.model.grading === null
        ? $.model
        : $.evolve({
            grading: { ...$.model.grading, state: GradeState.cases.Editing.make({ draft: drafted(undefined) }) }
          }),
    PickedGrade: editDraft,
    TypedReason: editDraft,
    PressedSave: save,
    PressedCancel: ($) => $.evolve({ grading: null }),
    PressedUndo: save,
    Corrected: ($, { at, to }) => {
      const grading = $.model.grading
      if (grading === null) return $.model
      const { [grading.check]: _undone, ...others } = $.model.corrected
      const undoing = grading.state._tag === "Saving" && grading.state.draft.reason === UNDO
      return $.evolve({
        grading: {
          ...grading,
          state: undoing ? GradeState.cases.Undone.make({}) : GradeState.cases.Corrected.make({ to, at })
        },
        corrected: undoing ? others : { ...others, [grading.check]: { to, at } }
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
  },
  view: (h, model) => {
    const { history } = h.queries
    const { now, skill } = h.props
    const checks = AsyncResult.isSuccess(history)
      ? evidenceOf(history.value).map((check): EvidenceCheck => {
          const mine = model.corrected[check.key]
          const status: CheckStatus =
            mine === undefined || check.status._tag === "Voided" ? check.status : { _tag: "Corrected", ...mine }
          return { ...check, status }
        })
      : []
    const grading = model.grading
    const original = checkOf(checks, grading?.check)
    if (AsyncResult.isSuccess(history) && checks.length === 0) {
      return EmptyState(h, {
        title: "No checks yet",
        level: 3,
        body: "Each question your agent asks about this skill shows here, with its grade."
      })
    }
    return Stack(h, { gap: 4 }).children(
      EvidenceList(h, {
        key: "evidence",
        now,
        label: `Checks of ${skill}`,
        scope: "skill",
        checks,
        loading: !AsyncResult.isSuccess(history),
        menuOpen: model.menuOpen,
        onMenu: (check, open) => EvidenceMessage.OpenedMenu({ check, open }),
        onPick: (check, action) => EvidenceMessage.PickedAction({ check, action }),
        detailsOpen: model.detailsOpen,
        onDetails: (check, open) => EvidenceMessage.OpenedDetails({ check, open }),
        confirming:
          model.removing === null
            ? undefined
            : {
                check: model.removing.check,
                working: model.removing.working,
                error: model.removing.error ?? undefined,
                onConfirm: EvidenceMessage.ConfirmedRemove(),
                onClose: EvidenceMessage.ClosedRemove()
              }
      }),
      grading !== null &&
        original !== undefined &&
        CorrectGradeForm(h, {
          key: `grade:${grading.check}`,
          now,
          original: { outcome: original.outcome, by: original.by, at: original.at },
          state: grading.state,
          onEdit: EvidenceMessage.PressedEdit(),
          onPick: (outcome) => EvidenceMessage.PickedGrade({ outcome }),
          onReason: (reason) => EvidenceMessage.TypedReason({ reason }),
          onSave: EvidenceMessage.PressedSave(),
          onCancel: EvidenceMessage.PressedCancel(),
          onUndo: EvidenceMessage.PressedUndo()
        })
    )
  }
}).pipe(Component.provide(Layer.mergeAll(VoidCheck.layer, CorrectGrade.layer).pipe(Layer.provideMerge(ReadsLive))))
