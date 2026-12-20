/** The skill map editor's view: the map, the skill picked in it, and the steps not yet saved. */
import {
  Box,
  Checkbox,
  Graph,
  Heading,
  Node,
  Notice,
  Pressable,
  Row,
  Stack,
  Text,
  TextField
} from "@tutor/design-system/web"
import type { SkillSeed } from "@tutor/domain"
import type { Html } from "effect/ui/html"
import { loopWords, pendingEdits, type Seeds } from "./dagEditor.logic.ts"
import { DagMessage, type DagModel, DagNotice } from "./dagEditor.model.ts"

type H = Html.H<DagMessage>

const noticeView = (h: H, notice: DagNotice) =>
  DagNotice.match(notice, {
    Refused: ({ reason }) => Notice(h, { text: reason, detail: "Nothing was sent." }),
    Conflict: () =>
      Notice(h, {
        text: "Someone changed this map since you opened it, so your changes weren't sent.",
        detail: "Reload the map to see it as it is now. Changes not yet sent are dropped.",
        action: { label: "Reload map", onPress: DagMessage.PressedReload() }
      }),
    Saved: ({ count }) => Notice(h, { text: count === 1 ? "One change saved." : `${count} changes saved.` }),
    Unavailable: () =>
      Notice(h, {
        text: "This server can't save skill maps yet.",
        detail: "Your changes stay here, unsent, until it can."
      }),
    Failed: ({ status }) =>
      Notice(h, {
        text: status === 0 ? "The tutor couldn't be reached." : "The server refused a change.",
        detail: "It and the changes after it stay here, unsent. Try again."
      })
  })

const needsView = (h: H, skills: Seeds, skill: SkillSeed) =>
  Stack(h, { gap: 2 }).children(
    Heading(h, 3).children("What it needs first"),
    skills.length === 1
      ? Text(h, { tone: "quiet" }).children("It is the only skill so far.")
      : skills
          .filter((other) => other.id !== skill.id)
          .map((other) => {
            const checked = skill.prerequisites.includes(other.id)
            const loop = checked ? null : loopWords(skills, skill.id, other.id)
            return Checkbox(h, {
              key: `need-${other.id}`,
              label: other.name,
              ...(loop === null
                ? {}
                : { detail: `It already needs "${skill.name}", so ticking it would make a loop.` }),
              checked,
              onToggle: () => DagMessage.ToggledNeed({ prerequisite: other.id })
            })
          })
  )

const selectedView = (h: H, skills: Seeds, skill: SkillSeed, model: DagModel) => {
  const at = skills.findIndex((s) => s.id === skill.id)
  return Box(h, { pad: 4, line: true, radius: 2 }).children(
    Stack(h, { gap: 4 }).children(
      Heading(h, 2).children(skill.name),
      Row(h, { gap: 2, align: "end", wrap: true }).children(
        TextField(h, {
          key: "rename",
          label: "New name",
          value: model.renameTo,
          onUpdate: (value) => DagMessage.TypedRename({ value }),
          onSubmit: () => DagMessage.PressedRename()
        }),
        Pressable(h, { label: "Rename", onPress: DagMessage.PressedRename() })
      ),
      Row(h, { gap: 2, wrap: true }).children(
        Pressable(h, { label: "Move up", disabled: at <= 0, onPress: DagMessage.PressedMove({ by: -1 }) }),
        Pressable(h, {
          label: "Move down",
          disabled: at >= skills.length - 1,
          onPress: DagMessage.PressedMove({ by: 1 })
        })
      ),
      needsView(h, skills, skill),
      Stack(h, { gap: 2 }).children(
        Heading(h, 3).children("Split in two"),
        Text(h, { tone: "quiet" }).children(
          "The first part keeps what it needs. The second needs the first, and whatever needed this skill needs the second."
        ),
        Row(h, { gap: 2, align: "end", wrap: true }).children(
          TextField(h, {
            key: "first-part",
            label: "First part",
            value: model.firstPart,
            onUpdate: (value) => DagMessage.TypedFirstPart({ value })
          }),
          TextField(h, {
            key: "second-part",
            label: "Second part",
            value: model.secondPart,
            onUpdate: (value) => DagMessage.TypedSecondPart({ value })
          }),
          Pressable(h, { label: "Split", onPress: DagMessage.PressedSplit() })
        )
      )
    )
  )
}

export const dagView = (h: H, skills: Seeds, model: DagModel) => {
  const pending = pendingEdits(model.steps).length
  const selected = skills.find((s) => s.id === model.selected)
  const byId = new Map<string, SkillSeed>(skills.map((s) => [s.id, s]))
  const edges = skills.flatMap((s) =>
    s.prerequisites.map((p) => ({ from: p, to: s.id, words: `"${s.name}" needs "${byId.get(p)?.name ?? p}"` }))
  )
  return Stack(h, { gap: 5 }).children(
    Text(h, { tone: "quiet" }).children("Each skill sits below what it needs. Press one to change it."),
    Graph(h, { label: "Skill map", nodes: skills.map((s) => s.id), edges }, (id) => {
      const skill = byId.get(id)
      return Node(h, {
        label: skill?.name ?? id,
        selected: id === model.selected,
        onPress: skill === undefined ? undefined : DagMessage.PressedSkill({ skillId: skill.id })
      })
    }),
    selected !== undefined && selectedView(h, skills, selected, model),
    Row(h, { gap: 2, align: "end", wrap: true }).children(
      TextField(h, {
        key: "new-skill",
        label: "New skill",
        value: model.newName,
        onUpdate: (value) => DagMessage.TypedNewName({ value }),
        onSubmit: () => DagMessage.PressedAdd()
      }),
      Pressable(h, { label: "Add skill", onPress: DagMessage.PressedAdd() })
    ),
    model.notice !== null && noticeView(h, model.notice),
    Stack(h, { gap: 2 }).children(
      Text(h, { tone: "quiet" })
        .attr("role", "status")
        .children(
          model.saving
            ? "Saving."
            : pending === 0
              ? "Every change is saved."
              : pending === 1
                ? "One change not saved yet."
                : `${pending} changes not saved yet.`
        ),
      Row(h, { gap: 2, wrap: true }).children(
        Pressable(h, { label: "Undo", disabled: model.steps.length === 0, onPress: DagMessage.PressedUndo() }),
        Pressable(h, { label: "Reset", disabled: model.steps.length === 0, onPress: DagMessage.PressedReset() }),
        Pressable(h, {
          label: "Save",
          emphasis: "primary",
          disabled: pending === 0 || model.saving,
          onPress: DagMessage.PressedSave()
        })
      )
    )
  )
}
