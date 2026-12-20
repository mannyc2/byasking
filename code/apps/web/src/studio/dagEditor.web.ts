/**
 * The skill map editor. Every step is checked before it is taken and kept here until Save, which sends the steps'
 * changes in order against the version each one before it made. A refusal from the server stops the rest, which
 * stay here unsent.
 */
import { CourseId } from "@tutor/domain"
import { Effect, Layer } from "effect"
import { Command, Component } from "effect/ui"
import { Html } from "effect/ui/html"
import { notThereYet } from "../services/http.ts"
import { StudioApi } from "./api.ts"
import {
  addSkill,
  dropSent,
  moveSkill,
  type Outcome,
  pendingEdits,
  renameSkill,
  splitSkill,
  toggleNeed
} from "./dagEditor.logic.ts"
import { baseMap, DagMessage, DagModel, DagNotice, DagProps, emptyDag, shownSkills } from "./dagEditor.model.ts"
import { dagView } from "./dagEditor.view.ts"
import { StudioCourse } from "./reads.ts"
import { SaveSkillMap } from "./writes.ts"

/** Reads the course again, so the map is the one on the server now. */
const ReloadMap = Command.make("ReloadStudioMap", { args: { courseId: CourseId } }, ({ courseId }) =>
  Effect.as(StudioCourse.invalidate({ courseId }), Component.noop)
)

/** A step taken, with the fields it used cleared, or the reason it wasn't. */
const took = (model: DagModel, outcome: Outcome, cleared: Partial<DagModel>): Partial<DagModel> =>
  outcome._tag === "Refused"
    ? { notice: DagNotice.Refused({ reason: outcome.reason }) }
    : { ...cleared, steps: [...model.steps, outcome.step], notice: null }

const stoppedNotice = (status: number): DagNotice =>
  status === 409 ? DagNotice.Conflict() : notThereYet(status) ? DagNotice.Unavailable() : DagNotice.Failed({ status })

export const StudioDagEditorNoDeps = Html.component({
  name: "StudioDagEditor",
  props: DagProps,
  model: DagModel,
  message: DagMessage
}).make({
  init: () => emptyDag,
  update: {
    PressedSkill: ($, { skillId }) => {
      const picked = $.model.selected === skillId ? null : skillId
      const name = shownSkills($.props, $.model).find((s) => s.id === picked)?.name ?? ""
      return $.evolve({ selected: picked, renameTo: name, firstPart: "", secondPart: "", notice: null })
    },
    TypedNewName: ($, { value }) => $.evolve({ newName: value }),
    PressedAdd: ($) =>
      $.evolve(took($.model, addSkill(shownSkills($.props, $.model), $.model.newName), { newName: "" })),
    TypedRename: ($, { value }) => $.evolve({ renameTo: value }),
    PressedRename: ($) => {
      const { renameTo, selected } = $.model
      if (selected === null) return $.model
      return $.evolve(took($.model, renameSkill(shownSkills($.props, $.model), selected, renameTo), {}))
    },
    TypedFirstPart: ($, { value }) => $.evolve({ firstPart: value }),
    TypedSecondPart: ($, { value }) => $.evolve({ secondPart: value }),
    PressedSplit: ($) => {
      const { firstPart, secondPart, selected } = $.model
      if (selected === null) return $.model
      const outcome = splitSkill(shownSkills($.props, $.model), selected, firstPart, secondPart)
      return $.evolve(took($.model, outcome, { selected: null, firstPart: "", secondPart: "" }))
    },
    PressedMove: ($, { by }) => {
      const { selected } = $.model
      if (selected === null) return $.model
      return $.evolve(took($.model, moveSkill(shownSkills($.props, $.model), selected, by), {}))
    },
    ToggledNeed: ($, { prerequisite }) => {
      const { selected } = $.model
      if (selected === null) return $.model
      return $.evolve(took($.model, toggleNeed(shownSkills($.props, $.model), selected, prerequisite), {}))
    },
    PressedUndo: ($) => $.evolve({ steps: $.model.steps.slice(0, -1), notice: null }),
    PressedReset: ($) => $.evolve({ steps: [], notice: null, selected: null }),
    PressedSave: ($) => {
      const edits = pendingEdits($.model.steps)
      if (edits.length === 0 || $.model.saving) return $.model
      const { courseId, version } = baseMap($.props, $.model)
      return $.evolve({ saving: true, notice: null }).run(
        SaveSkillMap.make({ courseId, version, edits }).pipe(
          Command.map((outcome) => DagMessage.SaveEnded({ outcome }))
        )
      )
    },
    SaveEnded: ($, { outcome }) => {
      const { saved, steps } = $.model
      if (outcome._tag === "Saved") {
        const count = pendingEdits(steps).length
        return $.evolve({ saving: false, steps: [], saved: outcome.view ?? saved, notice: DagNotice.Saved({ count }) })
      }
      const { sent, status, view } = outcome
      return $.evolve({
        saving: false,
        steps: dropSent(steps, sent),
        saved: view ?? saved,
        notice: stoppedNotice(status)
      })
    },
    PressedReload: ($) =>
      $.evolve({ saved: null, steps: [], notice: null, selected: null }).run(
        ReloadMap.make({ courseId: $.props.map.courseId })
      )
  },
  view: (h, model) => dagView(h, shownSkills(h.props, model), model)
})

/** The editor with its own writes, over the page's HttpClient. */
export const StudioDagEditor = StudioDagEditorNoDeps.pipe(
  Component.provide(SaveSkillMap.layer.pipe(Layer.provide(StudioApi.layer)))
)
