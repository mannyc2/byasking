/** Adding a skill to the map, or changing one that's there, in one dialog that saves as it closes. */
import { SkillMapView } from "@tutor/core/capabilities/skillMap"
import { ApiClient } from "@tutor/core/client"
import { Checkbox, Dialog, Heading, Pressable, SelectField, Stack, Text, TextField } from "@tutor/design-system/web"
import { SkillId } from "@tutor/domain"
import { Layer, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { SaveOutcome, SaveSkillMap } from "./api.ts"
import { canBuildOn, draftChanges, draftPlaces, type Outcome, splitChanges } from "./mapEdits.logic.ts"

const EditorModel = Schema.Struct({
  name: Schema.String,
  needs: Schema.Array(SkillId),
  /** Undefined until the owner picks: where it is now, or last when it's new. */
  after: Schema.UndefinedOr(Schema.NullOr(SkillId)),
  /** The names of its two parts, while it's being split. */
  split: Schema.NullOr(Schema.Struct({ first: Schema.String, second: Schema.String })),
  saving: Schema.Boolean,
  problem: Schema.NullOr(Schema.String)
})
type EditorModel = typeof EditorModel.Type

const EditorMessage = UiSchema.TaggedEnum({
  TypedName: { value: Schema.String },
  ToggledNeed: { skillId: SkillId },
  PickedPlace: { after: Schema.NullOr(SkillId) },
  PressedSplit: { open: Schema.Boolean },
  TypedFirst: { value: Schema.String },
  TypedSecond: { value: Schema.String },
  PressedSave: {},
  Ended: { outcome: SaveOutcome },
  PressedClose: {}
})
type EditorMessage = typeof EditorMessage.Type
type H = Html.H<EditorMessage>

const EditorEvents = UiSchema.TaggedEnum({
  /** The map as the server has it now, which the page shows before it reads the course again. */
  Saved: { map: SkillMapView },
  Closed: {}
})

const EditorProps = Schema.Struct({
  map: SkillMapView,
  /** The skill to change, or `null` to add one. */
  skillId: Schema.NullOr(SkillId)
})

/** Why the server stopped part way, from its status. */
export const mapFailureWords = (status: number): string => {
  switch (status) {
    case 0:
      return "The tutor couldn't be reached. Try again."
    case 409:
      return "This map was changed somewhere else since you opened it. Close this and look at it again."
    default:
      return "The map can't be changed that way."
  }
}

/** The first place in the order, as a choice's value: a skill's id is never empty. */
const FIRST = ""

const Needs = (h: H, { needs }: EditorModel, { map, skillId }: typeof EditorProps.Type) => {
  const now = map.skills.find(({ id }) => id === skillId)?.prerequisites ?? []
  const all = canBuildOn(map.skills, skillId)
  // What it builds on already comes first, so it's in view in a long list.
  const choices = [...all.filter(({ id }) => now.includes(id)), ...all.filter(({ id }) => !now.includes(id))]
  const hidden = map.skills.length - choices.length - (skillId === null ? 0 : 1)
  return Stack(h, { gap: 2 }).children(
    Heading(h, 3, { role: "label" }).children("Builds on"),
    choices.length === 0
      ? Text(h, { role: "small", tone: "quiet" }).children("Every other skill builds on this one.")
      : h.div
          .class("w-skill-needs")
          .attrs({ role: "group", "aria-label": "Builds on" })
          .children(
            choices.map(({ id, name }) =>
              Checkbox(h, {
                key: `need-${id}`,
                label: name,
                checked: needs.includes(id),
                onToggle: () => EditorMessage.ToggledNeed({ skillId: id })
              })
            )
          ),
    choices.length > 0 &&
      hidden > 0 &&
      Text(h, { role: "small", tone: "quiet" }).children("Skills that build on this one aren't listed.")
  )
}

const Place = (h: H, model: EditorModel, { map, skillId }: typeof EditorProps.Type) => {
  const { at, places } = draftPlaces(map.skills, skillId, model)
  return (
    places.length > 1 &&
    SelectField(h, {
      key: "place",
      label: "Taught after",
      value: at ?? FIRST,
      choices: places.map(({ after, name }) => ({ value: after ?? FIRST, label: name })),
      onPick: (value) => EditorMessage.PickedPlace({ after: places.find((p) => p.after === value)?.after ?? null })
    })
  )
}

const Split = (h: H, { first, second }: { readonly first: string; readonly second: string }) =>
  Stack(h, { gap: 4 }).children(
    Text(h, { tone: "quiet" }).children("The second part will build on the first."),
    TextField(h, {
      key: "first",
      label: "First part",
      value: first,
      onUpdate: (value) => EditorMessage.TypedFirst({ value })
    }),
    TextField(h, {
      key: "second",
      label: "Second part",
      value: second,
      onUpdate: (value) => EditorMessage.TypedSecond({ value }),
      onSubmit: () => EditorMessage.PressedSave()
    })
  )

const asked = ({ split, ...draft }: EditorModel, { map, skillId }: typeof EditorProps.Type): Outcome =>
  split !== null && skillId !== null
    ? splitChanges(map.skills, skillId, split.first, split.second)
    : draftChanges(map.skills, skillId, draft)

export const SkillEditorNoDeps = Html.component({
  name: "SkillEditor",
  props: EditorProps,
  model: EditorModel,
  message: EditorMessage,
  events: EditorEvents
}).make({
  init: ($) => {
    const { map, skillId } = $.props
    const skill = map.skills.find(({ id }) => id === skillId)
    return $.set({
      name: skill?.name ?? "",
      needs: skill?.prerequisites ?? [],
      after: undefined,
      split: null,
      saving: false,
      problem: null
    })
  },
  update: {
    TypedName: ($, { value }) => $.evolve({ name: value, problem: null }),
    ToggledNeed: ($, { skillId }) => {
      const { needs } = $.model
      return $.evolve({
        needs: needs.includes(skillId) ? needs.filter((id) => id !== skillId) : [...needs, skillId],
        problem: null
      })
    },
    PickedPlace: ($, { after }) => $.set({ ...$.model, after, problem: null }),
    PressedSplit: ($, { open }) => $.evolve({ split: open ? { first: "", second: "" } : null, problem: null }),
    TypedFirst: ($, { value }) => $.set({ ...$.model, split: { second: "", ...$.model.split, first: value } }),
    TypedSecond: ($, { value }) => $.set({ ...$.model, split: { first: "", ...$.model.split, second: value } }),
    PressedSave: ($) => {
      if ($.model.saving) return $.model
      const outcome = asked($.model, $.props)
      if (outcome._tag === "Refused") return $.evolve({ problem: outcome.reason })
      if (outcome.changes.length === 0) return $.emit(EditorEvents.Closed())
      const { courseId, version } = $.props.map
      return $.evolve({ saving: true, problem: null }).run(
        SaveSkillMap.make({ courseId, version, edits: outcome.changes }).pipe(
          Command.map((ended) => EditorMessage.Ended({ outcome: ended }))
        )
      )
    },
    Ended: ($, { outcome }) => {
      const saved = outcome.view === null ? [] : [EditorEvents.Saved({ map: outcome.view })]
      return outcome._tag === "Saved"
        ? $.evolve({ saving: false }).emit(...saved, EditorEvents.Closed())
        : $.evolve({ saving: false, problem: mapFailureWords(outcome.status) }).emit(...saved)
    },
    PressedClose: ($) => $.emit(EditorEvents.Closed())
  },
  view: (h, model) => {
    const { map, skillId } = h.props
    const { problem, saving, split } = model
    const skill = map.skills.find(({ id }) => id === skillId)
    const title = skill === undefined ? "Add a skill" : split === null ? "Edit skill" : `Split ${skill.name} in two`
    const save = split !== null ? "Split" : skill === undefined ? "Add skill" : "Save"
    return Dialog(
      h,
      { key: "skill", open: true, title, locked: saving, onClose: EditorMessage.PressedClose() },
      Stack(h, { gap: 5 }).children(
        ...(split !== null
          ? [Split(h, split)]
          : [
              TextField(h, {
                key: "name",
                label: "Name",
                value: model.name,
                onUpdate: (value) => EditorMessage.TypedName({ value }),
                onSubmit: () => EditorMessage.PressedSave()
              }),
              map.skills.length > (skill === undefined ? 0 : 1) && Needs(h, model, h.props),
              Place(h, model, h.props)
            ]),
        problem !== null && Text(h).attr("role", "alert").children(problem)
      ),
      [
        ...(split === null && skill !== undefined
          ? [
              Pressable(h, {
                label: "Split in two",
                emphasis: "bare",
                disabled: saving,
                onPress: EditorMessage.PressedSplit({ open: true })
              })
                .key("split")
                .class("w-skill-split")
            ]
          : []),
        split === null
          ? Pressable(h, { label: "Cancel", disabled: saving, onPress: EditorMessage.PressedClose() }).key("cancel")
          : Pressable(h, {
              label: "Back",
              disabled: saving,
              onPress: EditorMessage.PressedSplit({ open: false })
            }).key("back"),
        Pressable(h, {
          label: saving ? "Saving" : save,
          emphasis: "primary",
          disabled: saving,
          onPress: EditorMessage.PressedSave()
        }).key("save")
      ]
    )
  }
})

export const SkillEditor = SkillEditorNoDeps.pipe(
  Component.provide(SaveSkillMap.layer.pipe(Layer.provide(ApiClient.layer)))
)
